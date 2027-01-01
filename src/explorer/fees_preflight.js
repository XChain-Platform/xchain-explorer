/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************
 *
 * XChain Explorer - fee quotes and pre-flight
 *
 * The indexer-proxying routes: native and oracle fee quotes, the fee schedule, and
 * the pre-flight dry run, plus the coin-code parser they all resolve their upstream
 * with and the size ceilings pre-flight refuses above.
 *
 * Authored as a class body and installed onto XChainExplorer.prototype by
 * explorer/install.js, so `this` is the explorer instance at call time.
 *
 ********************************************************************/

'use strict';

const IndexerConnector = require('../connectors/indexer.js');
const { feeScheduleCache } = require('./fees_preflight/fee_schedule_cache.js');
// Module-scope logger, not a method on the class these parts install onto: every
// log line below reaches the shipper api.js installs, exactly as it did inline.
const { getLogger } = require('../observability');
const log = getLogger();

// The entry's live read-through view of process.env, handed over at install time
// (see mirror_gate.js for why this is not required here).
let configEnv = null;

function useHostBindings(host){
    configEnv = host.configEnv;
}

// Upper bound on the pre-flight `params` string, in UTF-8 bytes: the protocol's
// OWN ENVELOPE_MAX_PAYLOAD ceiling (xchain-documentation/protocol/constants.js,
// mirrored in xchain-decoder), so this proxy is never the component that refuses
// an action the indexer would have judged.

// Payload SIZE is not a work multiplier upstream: the 250-command consensus cap,
// the 8-pending admission window and the 10s timeout bound the indexer dry-run,
// and the POST route's own rate limiter bounds the bytes per minute.
// The ceilings are UTF-8 bytes (the protocol's own ceiling is bytes), not UTF-16 units.
const MAX_PREFLIGHT_PARAMS_LENGTH = 390000;

// Upper bound on the `source` address string. Unchanged; an address is orders
// of magnitude below this and it only exists to keep the field bounded.
const MAX_PREFLIGHT_SOURCE_LENGTH = 4096;

const MAX_PROXY_ACTION_LENGTH = 256;
const ORACLE_ESCROW_TEXT = /^[0-9]+(\.[0-9]*)?$/;
const MAX_ORACLE_ESCROW_LENGTH = 80;

// Bounds on the outputs a pre-flight caller may name; the indexer applies the same ones.
const MAX_FEE_OUTPUTS = 100;
const MAX_FEE_OUTPUTS_TEXT = 32768;
const MAX_FEE_OUTPUT_ADDRESS = 128;
const MAX_FEE_OUTPUT_VALUE = 32;

// The transaction outputs of a pre-flight: a list in a POST body, the same list as JSON text in
// a query. Answers undefined when none were given and null when they cannot be read.
function readFeeOutputs(value){
    if(value === undefined || value === null || value === '') return undefined;
    if(typeof value === 'string'){
        if(value.length > MAX_FEE_OUTPUTS_TEXT) return null;
        try { value = JSON.parse(value); } catch(e){ return null; }
    }
    if(!Array.isArray(value) || value.length > MAX_FEE_OUTPUTS) return null;
    let outputs = [];
    for(let output of value){
        if(output === null || typeof output !== 'object' || Array.isArray(output)) return null;
        let address = output.address === undefined ? null : output.address;
        let amount  = ['string', 'number'].includes(typeof output.value) ? String(output.value) : '';
        if(address !== null && (typeof address !== 'string' || address.length > MAX_FEE_OUTPUT_ADDRESS)) return null;
        if(amount.length > MAX_FEE_OUTPUT_VALUE || !/^\d+(\.\d+)?$/.test(amount)) return null;
        outputs.push({ address, value: amount });
    }
    return outputs;
}

// Validate the normalized name but retain the raw wire value: BATCH parses its literal prefix.
function validProxyAction(action){
    let raw = String(action);
    return raw.length <= MAX_PROXY_ACTION_LENGTH && /^[A-Z0-9_]{1,32}$/.test(raw.trim().toUpperCase());
}

// Answer upstream failures for both fee quotes, preflight and feeschedule.
// Mark a transient failure retryable and carry Retry-After when the indexer names one.
// Keep a refusal or error verdict bare.

// Prevent clients from re-sending a request the indexer already judged.
// Preserve one response contract across all four proxy routes.
function sendUpstreamError(res, e, message){
    let body = { error: message, code: 'UPSTREAM_ERROR' };
    if(e && e.retryable === true){
        body.retryable = true;
        if(e.retryAfter > 0 && typeof res.set === 'function') res.set('Retry-After', String(e.retryAfter));
    }
    return res.status(502).json(body);
}

const INDEXER_OUTAGE_CODES = new Set(['INDEXER_NOT_READY', 'INDEXER_INTERNAL']);

function indexerOutage(result){
    if(!result || typeof result !== 'object' || !INDEXER_OUTAGE_CODES.has(result.code)) return null;
    return Object.assign(new Error(String(result.error || 'indexer error')), {
        code: result.code,
        retryable: result.retryable === true
    });
}

function feeQuoteArgs(action, params, source, feeOutputSats, util){
    return {
        action, params, source,
        feeOutputSats: util.isNull(feeOutputSats) ? undefined : String(feeOutputSats)
    };
}

class FeesPreflight {

    // Resolve an explorer coin code (e.g. 'BTC', 'TBTC', 'RDOGE') to its base coin + network
    // using the configured prefix map. Returns { coin, network } or null when unrecognised.
    parseCoinCode(code, config){
        code = String(code || '').toUpperCase();
        let prefixes = config['COIN_PREFIXES'] || { mainnet: '', testnet: 'T', regtest: 'R' };
        let coins    = config['COIN_NETWORKS'] || {};
        // Non-empty prefixes (T/R) first so 'TBTC' isn't mis-read as a mainnet coin named 'TBTC'.
        for(let network in prefixes){
            let p = prefixes[network];
            if(p && code.startsWith(p)){
                let base = code.slice(p.length);
                if(coins[base]) return { coin: base, network };
            }
        }
        if(coins[code]) return { coin: code, network: 'mainnet' };
        return null;
    }

    // Native-coin fee pre-flight (proxy to the colocated indexer's `feequote`).
    // GET /{COIN}/api/feequote?action=ISSUE&params=0|NEWTICK&source=...&feeOutputSats=...
    async processFeeQuoteRequest(req, res, exact = false){
        try {
            let config = await this.configInfo.getConfig();
            let parsed = this.parseCoinCode(req.params.coin, config);
            if(!parsed)
                return res.status(404).json({ error: 'unknown coin', code: 'UNKNOWN_COIN' });
            let url = IndexerConnector.resolveIndexerUrl(parsed.coin, parsed.network);
            if(!url)
                return res.status(501).json({ error: 'native fee pre-flight unavailable (indexer API not configured for ' + parsed.coin + '/' + parsed.network + ')', code: 'INDEXER_NOT_CONFIGURED' });
            let early = (String(req.method || 'GET').toUpperCase() === 'POST') ? (req.body || {}) : (req.query || {});
            if(this.util.isNull(early.action))
                return res.status(400).json({ error: 'action is required', code: 'MISSING_PARAMETER' });
            // Validate the proxied query params before forwarding to the indexer.
            // Express yields arrays for repeated keys (?action=A&action=B) and none of
            // these are type/charset/length-checked on this hop, so an arbitrary-shape or
            // unbounded value would reach the indexer's feequote endpoint. Mirror the
            // sibling proof routes in this file, which anchor every query param before use.
            // A POST reads its JSON body (the largest legal params cannot ride a query
            // string); anything else reads the query string, as before.
            let isPost        = String(req.method || 'GET').toUpperCase() === 'POST';
            let input         = isPost ? (req.body || {}) : (req.query || {});
            let action        = input.action;
            let params        = input.params;   // pipe-delimited string; the indexer splits it
            let source        = input.source;
            let feeOutputSats = input.feeOutputSats;
            if(Array.isArray(action) || Array.isArray(params) || Array.isArray(source) || Array.isArray(feeOutputSats))
                return res.status(400).json({ error: 'repeated query parameters are not allowed', code: 'INVALID_PARAMETER' });
            for(let field of ['action', 'params', 'source', 'feeOutputSats']){
                let value = input[field];
                if(value !== undefined && value !== null && typeof value !== 'string' && !(field === 'feeOutputSats' && typeof value === 'number'))
                    return res.status(400).json({ error: field + ' must be a string', code: 'INVALID_PARAMETER' });
            }
            action = String(action);
            if(!validProxyAction(action))
                return res.status(400).json({ error: 'invalid action', code: 'INVALID_ACTION' });
            if(exact && action.trim().toUpperCase() !== 'EXECUTE')
                return res.status(400).json({ error: 'feequoteexact only accepts EXECUTE', code: 'INVALID_ACTION' });
            if(!this.util.isNull(feeOutputSats) && !/^[0-9]+$/.test(String(feeOutputSats)))
                return res.status(400).json({ error: 'invalid feeOutputSats', code: 'INVALID_PARAMETER' });
            params = this.util.isNull(params) ? undefined : String(params);
            source = this.util.isNull(source) ? undefined : String(source);
            if((params && Buffer.byteLength(params, 'utf8') > (isPost ? MAX_PREFLIGHT_PARAMS_LENGTH : 8192)) || (source && Buffer.byteLength(source, 'utf8') > MAX_PREFLIGHT_SOURCE_LENGTH))
                return res.status(400).json({ error: 'parameter too long', code: 'INVALID_PARAMETER' });
            if(exact && !configEnv().EXPLORER_INDEXER_API_KEY)
                return res.status(503).json({ error: 'feequoteexact unavailable: EXPLORER_INDEXER_API_KEY is not configured', code: 'INDEXER_API_KEY_NOT_CONFIGURED' });
            let connector = new IndexerConnector(url);
            let args = feeQuoteArgs(action, params, source, feeOutputSats, this.util);
            let result = exact ? await connector.feequoteexact(args) : await this.feeQuoteWithBusyRetry(connector, args);
            let outage = indexerOutage(result);
            if(outage) return sendUpstreamError(res, outage, exact ? 'exact fee quote upstream error' : 'fee quote upstream error');
            return res.json(result);
        } catch(e){
            if(exact) log.error('FEE_QUOTE_EXACT_REQUEST_FAILED');
            else log.error('FEE_QUOTE_REQUEST_FAILED', { err: e.message || e });
            // `retryable` only for a transient upstream failure, so a client can tell a
            // blip from a verdict; the code and status stay as they were, because callers
            // already branch on them.
            return sendUpstreamError(res, e, exact ? 'exact fee quote upstream error' : 'fee quote upstream error');
        }
    }

    // GET /{COIN}/api/feequoteexact serves only the keyed EXECUTE quote.
    async processFeeQuoteExactRequest(req, res){
        return this.processFeeQuoteRequest(req, res, true);
    }

    // Absorb the indexer's RETRYABLE busy answer on the fee-quote hop: it time-boxes
    // its wait for the block-processing mutex and answers `busy, retryable` in
    // milliseconds. The wallet reads this endpoint on every fee-bearing compose with no
    // retry of its own, so forwarding busy verbatim refuses the compose. Absorbing it
    // here is cheap, this hop being colocated with the indexer.

    // Retry ONLY `busy && retryable`: a real verdict, valid or invalid, is never
    // re-asked, and neither is a transport failure, which the caller's catch turns into
    // a 502. The budget is a wall-clock deadline checked before each retry, so a
    // saturated indexer still answers rather than holding the request open.
    async feeQuoteWithBusyRetry(connector, args){
        let budgetMs = parseInt(configEnv().EXPLORER_FEEQUOTE_BUSY_RETRY_MS, 10);
        if(!(budgetMs > 0)) budgetMs = 6000;
        let deadline = Date.now() + budgetMs;
        let delayMs  = 250;
        let result   = await connector.feequote(args);
        while(result && result.busy === true && result.retryable === true && Date.now() < deadline){
            await new Promise(resolve => setTimeout(resolve, delayMs));
            delayMs = Math.min(delayMs * 2, 1000);
            result  = await connector.feequote(args);
        }
        return result;
    }

    // Oracle usage fee quote for a Mode B dispenser, a proxy to the colocated indexer's
    // `oraclefeequote`. A dispenser naming an ORACLE_ADDRESS must carry a native-coin
    // output paying the oracle operator; this tells a payer how much.

    // Same query-param hardening as processFeeQuoteRequest: reject repeated keys,
    // anchor every value, bound the lengths. Nothing is type-checked on this hop, so an
    // arbitrary-shape value would otherwise reach the indexer.
    async processOracleFeeQuoteRequest(req, res){
        try {
            let config = await this.configInfo.getConfig();
            let parsed = this.parseCoinCode(req.params.coin, config);
            if(!parsed)
                return res.status(404).json({ error: 'unknown coin', code: 'UNKNOWN_COIN' });
            let url = IndexerConnector.resolveIndexerUrl(parsed.coin, parsed.network);
            if(!url)
                return res.status(501).json({ error: 'oracle fee quote unavailable (indexer API not configured for ' + parsed.coin + '/' + parsed.network + ')', code: 'INDEXER_NOT_CONFIGURED' });

            let fields = ['oracleAddress','giveCoin','giveTick','fiatCode','getCoin','giveEscrow','blockTime'];
            let q = {};
            for(let f of fields){
                if(Array.isArray(req.query[f]))
                    return res.status(400).json({ error: 'repeated query parameters are not allowed', code: 'INVALID_PARAMETER' });
                q[f] = this.util.isNull(req.query[f]) ? undefined : String(req.query[f]);
                if(q[f] !== undefined && q[f].length > 256)
                    return res.status(400).json({ error: 'parameter too long', code: 'INVALID_PARAMETER' });
            }
            if(this.util.isNull(q.oracleAddress) || this.util.isNull(q.giveTick) || this.util.isNull(q.fiatCode))
                return res.status(400).json({ error: 'oracleAddress, giveTick and fiatCode are required', code: 'MISSING_PARAMETER' });
            if(!/^[A-Z]{3,5}$/.test(q.fiatCode))
                return res.status(400).json({ error: 'invalid fiatCode', code: 'INVALID_PARAMETER' });
            for(let f of ['giveCoin','getCoin'])
                if(q[f] !== undefined && !/^[A-Z]{2,10}$/.test(q[f]))
                    return res.status(400).json({ error: 'invalid ' + f, code: 'INVALID_PARAMETER' });
            if(q.giveEscrow !== undefined &&
                (q.giveEscrow.length > MAX_ORACLE_ESCROW_LENGTH || !ORACLE_ESCROW_TEXT.test(q.giveEscrow)))
                return res.status(400).json({ error: 'invalid giveEscrow', code: 'INVALID_PARAMETER' });
            if(q.blockTime !== undefined &&
                (!/^[1-9][0-9]*$/.test(q.blockTime) || !Number.isSafeInteger(Number(q.blockTime))))
                return res.status(400).json({ error: 'invalid blockTime', code: 'INVALID_PARAMETER' });

            let connector = new IndexerConnector(url);
            let result = await connector.oraclefeequote(q);
            let outage = indexerOutage(result);
            if(outage) return sendUpstreamError(res, outage, 'oracle fee quote upstream error');
            return res.json(result);
        } catch(e){
            log.error('ORACLE_FEE_QUOTE_REQUEST_FAILED', { err: e.message || e });
            return sendUpstreamError(res, e, 'oracle fee quote upstream error');
        }
    }

    // Public validity-first pre-flight ("would the indexer accept this action?"), a
    // thin proxy to the indexer's `preflight` JSON-RPC, whose height-keyed verdict memo
    // lives there. Same validation shape as processFeeQuoteRequest: reject repeated
    // params, charset-check the action, cap param/source lengths.

    // Serves BOTH registrations, since they are one endpoint over two transports and
    // the verdict must not depend on which the caller picked. The POST exists because
    // the largest legal input cannot ride a query string; see the route registration.
    async processPreflightRequest(req, res){
        try {
            let config = await this.configInfo.getConfig();
            let parsed = this.parseCoinCode(req.params.coin, config);
            if(!parsed)
                return res.status(404).json({ error: 'unknown coin', code: 'UNKNOWN_COIN' });
            let url = IndexerConnector.resolveIndexerUrl(parsed.coin, parsed.network);
            if(!url)
                return res.status(501).json({ error: 'pre-flight unavailable (indexer API not configured for ' + parsed.coin + '/' + parsed.network + ')', code: 'INDEXER_NOT_CONFIGURED' });
            // One input object for both transports. A POST reads its JSON body; anything else
            // reads the query string. `req.body` is undefined on a body-less POST under
            // body-parser 2.x, so it is defaulted rather than dereferenced.
            let input = (String(req.method || 'GET').toUpperCase() === 'POST') ? (req.body || {}) : (req.query || {});
            if(this.util.isNull(input.action))
                return res.status(400).json({ error: 'action is required', code: 'MISSING_PARAMETER' });
            let action = input.action;
            let params = input.params;   // pipe-delimited string; the indexer splits it
            let source = input.source;
            // How the caller's real transaction will settle the protocol fee. The
            // verdict differs by mode, so it is passed through rather than assumed; omitted,
            // the indexer picks the chain's own default mode.
            let feeMode = input.feeMode;
            if(Array.isArray(action) || Array.isArray(params) || Array.isArray(source) || Array.isArray(feeMode))
                return res.status(400).json({ error: 'repeated query parameters are not allowed', code: 'INVALID_PARAMETER' });
            // Non-string scalars/objects reach here from a JSON body (and from bracket-notation
            // query keys), where String() would quietly stringify them into something the
            // indexer then judges. Refuse instead of forwarding "[object Object]".
            for(let field of ['action', 'params', 'source', 'feeMode']){
                let value = input[field];
                if(value !== undefined && value !== null && typeof value !== 'string')
                    return res.status(400).json({ error: field + ' must be a string', code: 'INVALID_PARAMETER' });
            }
            action = String(action);
            if(!validProxyAction(action))
                return res.status(400).json({ error: 'invalid action', code: 'INVALID_ACTION' });
            params = this.util.isNull(params) ? undefined : String(params);
            source = this.util.isNull(source) ? undefined : String(source);
            if((params && Buffer.byteLength(params, 'utf8') > MAX_PREFLIGHT_PARAMS_LENGTH) || (source && Buffer.byteLength(source, 'utf8') > MAX_PREFLIGHT_SOURCE_LENGTH))
                return res.status(400).json({ error: 'parameter too long', code: 'INVALID_PARAMETER' });
            if(!this.util.isNull(feeMode)){
                feeMode = String(feeMode).toLowerCase();
                if(feeMode !== 'xchain' && feeMode !== 'native')
                    return res.status(400).json({ error: 'invalid feeMode (expected xchain or native)', code: 'INVALID_PARAMETER' });
            } else {
                feeMode = undefined;
            }
            let feeOutputs = readFeeOutputs(input.feeOutputs);
            if(feeOutputs === null)
                return res.status(400).json({ error: 'invalid feeOutputs (expected at most ' + MAX_FEE_OUTPUTS +
                    ' { address, value } objects, value a decimal amount in coins)', code: 'INVALID_PARAMETER' });
            let request = { action, params, source, feeMode };
            if(feeOutputs !== undefined) request.feeOutputs = feeOutputs;
            let connector = new IndexerConnector(url);
            let result = await connector.preflight(request);
            let outage = indexerOutage(result);
            if(outage) return sendUpstreamError(res, outage, 'pre-flight upstream error');
            return res.json(result);
        } catch(e){
            log.error('PREFLIGHT_REQUEST_FAILED', { err: e.message || e });
            return sendUpstreamError(res, e, 'pre-flight upstream error');
        }
    }

    // Native-coin fee schedule + current oracle prices (proxy to the indexer's `feeschedule`).
    // GET /{COIN}/api/feeschedule
    // Read through the shared per-indexer cache: the answer is caller-independent and
    // costly upstream. The two quote routes above stay uncached, being caller-specific.
    async processFeeScheduleRequest(req, res){
        try {
            let config = await this.configInfo.getConfig();
            let parsed = this.parseCoinCode(req.params.coin, config);
            if(!parsed)
                return res.status(404).json({ error: 'unknown coin', code: 'UNKNOWN_COIN' });
            let url = IndexerConnector.resolveIndexerUrl(parsed.coin, parsed.network);
            if(!url)
                return res.status(501).json({ error: 'fee schedule unavailable (indexer API not configured for ' + parsed.coin + '/' + parsed.network + ')', code: 'INDEXER_NOT_CONFIGURED' });
            let result = await feeScheduleCache.get(url, () => new IndexerConnector(url).feeschedule());
            let outage = indexerOutage(result);
            if(outage) return sendUpstreamError(res, outage, 'fee schedule upstream error');
            return res.json(result);
        } catch(e){
            log.error('FEE_SCHEDULE_REQUEST_FAILED', { err: e.message || e });
            return sendUpstreamError(res, e, 'fee schedule upstream error');
        }
    }
}

// True for the one request the global json() body parser in api.js must NOT touch:
// POST /{COIN}/api/preflight parses its own body with a far larger ceiling (see the
// route registration), and the tight global parser would 413 a legal 250-command
// BATCH before the route-level parser ever ran. Exported here, beside the route it
// describes, so api.js cannot drift from the path the route actually claims.
function isPreflightPostRequest(req){
    if(!req || String(req.method || '').toUpperCase() !== 'POST') return false;
    return /^\/[^/]+\/api\/preflight\/?$/i.test(String(req.path || ''));
}

// Same predicate for POST /{COIN}/api/feequote, so the global json() parser can
// be told to skip it once the route registers its own body parser.
function isFeeQuotePostRequest(req){
    if(!req || String(req.method || '').toUpperCase() !== 'POST') return false;
    return /^\/[^/]+\/api\/feequote\/?$/i.test(String(req.path || ''));
}

module.exports = { methods: FeesPreflight.prototype, useHostBindings, isPreflightPostRequest, isFeeQuotePostRequest, MAX_PREFLIGHT_PARAMS_LENGTH };
