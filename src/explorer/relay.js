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
 * XChain Explorer - relay egress
 *
 * GET /{COIN}/relay: the one outbound fetch the explorer makes on a page's behalf,
 * with the SSRF guard that decides what it may connect to.
 *
 * Authored as a class body and installed onto XChainExplorer.prototype by
 * explorer/install.js, so `this` is the explorer instance at call time.
 *
 ********************************************************************/

'use strict';

const path      = require('path');
const net       = require('net');
const crypto    = require('crypto');
const ssrfGuard = require('../http/ssrf_guard.js');
// The token page's own description-to-URL rule, so the relay and the page can never
// disagree about which URL a token references.
const { tokenInfo_metadataUrl, tokenInfo_expectedHash } = require('../content/js/xchain/token_info.js');

// The entry file's own `axios` and `dns`, handed over at install time rather than
// required here. The SSRF suites build the explorer through proxyquire with both
// replaced in XChainExplorer.js's require map; a second require in this file would
// resolve the real modules and let a guard test fetch the live network.
// `dns` is used only to build the shared DNS-rebind lookup from http/ssrf_guard.js.
let axios      = null;
let safeLookup = null;

// The metadata gateways the token page constructs, relayed for any caller. Any other
// public host is relayed only for the exact URL a named token's description points at.
const RELAY_HOSTS = new Set([
    'arweave.net',
    'inscription-decoder.vercel.app',
    'ipfsc.crystalsuite.com'
]);
const RELAY_DEADLINE_MS = 10000;

function relayClientSignal(res){
    if(res && res.abortSignal) return res.abortSignal;
    if(!res || typeof res.once !== 'function') return undefined;
    const controller = new AbortController();
    res.once('close', () => {
        if(!res.writableEnded && !controller.signal.aborted) controller.abort();
    });
    return controller.signal;
}

function useHostBindings(host){
    // Refuse a missing dns binding before touching either binding: makeSafeLookup would
    // silently fall back to the real dns module, the live-network leak noted above
    if(!host.dns || typeof host.dns.lookup !== 'function')
        throw new Error('relay: host dns binding is missing; refusing to fall back to the real dns module');
    axios      = host.axios;
    safeLookup = ssrfGuard.makeSafeLookup(host.dns);
}

class RelayEgress {

    // SSRF guard helper: classify a resolved IP literal as a private, loopback,
    // link-local, CGNAT, unique-local or cloud-metadata address that the /relay
    // endpoint must refuse to connect to. Delegates to the canonical classifier
    // in http/ssrf_guard.js so /relay, the icon worker and the link cards share one
    // range list instead of drifting apart.
    isPrivateAddress(ip){
        return ssrfGuard.isPrivateAddress(ip);
    }

    // SSRF guard: a dns.lookup-compatible shim handed to axios so the address it
    // is about to connect to is checked against isPrivateAddress. Rejecting here
    // (rather than re-resolving separately) means there is no gap between the
    // check and the connection, closing the DNS-name / DNS-rebinding bypass of
    // the literal hostname blocklist.
    // Delegates to ssrf_guard.makeSafeLookup, so /relay, the icon worker and the link cards share
    // one DNS-rebind guard (all:true walk, fail-closed RELAY_DENIED) instead of two copies.
    ssrfSafeLookup(hostname, options, callback){
        return safeLookup(hostname, options, callback);
    }

    // Fetch token content through the bounded gateways the page constructs. Relaying
    // keeps extensionless metadata same-origin without exposing general outbound HTTP.
    async processRelayRequest(req, res){
        // Nothing to relay without a url parameter.
        if(!this.util.isNull(req.query.url)){
            try {
                // Parse and validate the requested URL.
                const parsed = new URL(req.query.url);

                // Protocol, address range and port first, each refusal with its own
                // status and code, before anything reads the database.
                const refusal = this.relayDestinationRefusal(parsed);
                if(refusal)
                    return res.status(refusal.status).json(refusal.body);

                const reference = await this.tokenMetadataReference(
                    req.query.coin, req.query.tick, parsed);
                if(!RELAY_HOSTS.has(parsed.hostname.toLowerCase()) && !reference.matches)
                    return res.status(403).json({ error: 'Destination not permitted', code: 'RELAY_DENIED' });

                // Answered only for the content kinds a page can actually use; anything
                // else falls through to the 503 below, exactly as before.
                if(await this.relayContent(parsed, res, reference.expectedHash))
                    return;
            } catch(e) {
                if(res.headersSent || res.destroyed || res.writableEnded) return;
                return res.status(400).json({ error: 'Invalid or unreachable URL', code: 'RELAY_FETCH_FAILED' });
            }
        }
        // Last resort for anything not relayed above: service unavailable.
        res.status(503).json({ error: 'service not available', code: 'SERVICE_UNAVAILABLE' });
    }

    /**
     * The destination gate for /relay: protocol, address range and port.
     *
     * @returns {{status:number, body:object}|null} the refusal to send, or null
     *          when the URL may be fetched
     */
    relayDestinationRefusal(parsed){
        // Only http and https may be relayed.
        if(!['http:', 'https:'].includes(parsed.protocol))
            return { status: 400, body: { error: 'Invalid protocol', code: 'RELAY_INVALID_PROTOCOL' } };

        // Block private, loopback and metadata IP ranges, which is what keeps
        // this endpoint from reaching the server's own network.
        // Node's URL parser wraps IPv6 in brackets (e.g. [::1]); strip them for matching
        const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
        // Literal-IP hosts never reach the dns.lookup shim below (Node's
        // net.connect skips a custom `lookup` for IP literals), so a private
        // literal would otherwise sail past the shim entirely. Check literals
        // here against the canonical range classifier, which covers IPv6 ULA
        // (fc00::/7 incl. fd00:ec2::254), CGNAT (100.64/10), and the full
        // link-local range that the drifted inline list below missed.
        if(net.isIP(hostname) && this.isPrivateAddress(hostname))
            return { status: 403, body: { error: 'Destination not permitted', code: 'RELAY_DENIED' } };
        const blocked = [
            /^localhost$/i,
            /^127\./,
            /^0\./,
            /^10\./,
            /^172\.(1[6-9]|2[0-9]|3[01])\./,
            /^192\.168\./,
            /^169\.254\./,
            /^::1$/,
            /^fc00:/,
            /^::ffff:/i,
            /^fe80:/i,
            /^\d+$/,
        ];
        if(blocked.some(r => r.test(hostname)))
            return { status: 403, body: { error: 'Destination not permitted', code: 'RELAY_DENIED' } };

        // Web ports only. Token metadata lives on ordinary web servers, so
        // nothing legitimate needs a non-web port, while an unrestricted port
        // turns this endpoint into a probe for services (databases, admin
        // panels) that happen to sit on a public address and therefore pass
        // the private-range checks above.
        const port = parsed.port === '' ? (parsed.protocol === 'https:' ? '443' : '80') : parsed.port;
        if(!['80', '443'].includes(port))
            return { status: 403, body: { error: 'Destination not permitted', code: 'RELAY_DENIED' } };

        // Nothing refused it. Which public hosts may be fetched is decided after this
        // gate, by RELAY_HOSTS or isTokenMetadataUrl.
        return null;
    }

    /**
     * Does the token `tick` on chain `coin` reference exactly this URL? True only when
     * its description derives, by the token page's own rule, to the same URL.
     *
     * @returns {boolean} false on any missing, unknown or unreadable input, never a throw
     */
    async isTokenMetadataUrl(coin, tick, parsed){
        return (await this.tokenMetadataReference(coin, tick, parsed)).matches;
    }

    async tokenMetadataReference(coin, tick, parsed){
        const absent = { matches: false, expectedHash: null };
        // Both identifiers must be single non-empty values; a repeated parameter arrives
        // as an array.
        if(typeof coin !== 'string' || typeof tick !== 'string' || !coin || !tick)
            return absent;
        // Only a chain this explorer holds a database for has tokens to consult.
        coin = coin.toUpperCase();
        if(!this.db.pools || !Object.prototype.hasOwnProperty.call(this.db.pools, coin))
            return absent;
        try {
            const description = await this.db.findTokenDescription({ coin, data: {} }, tick);
            if(this.util.isNull(description))
                return absent;
            // An action: or ord: description derives through page-only helpers and never
            // names a non-gateway host, so a throw there is simply no match.
            const derived = tokenInfo_metadataUrl(String(description));
            const matches = Boolean(derived) && new URL(derived).href === parsed.href;
            return { matches, expectedHash: matches ? tokenInfo_expectedHash(String(description)) : null };
        } catch(e) {
            return absent;
        }
    }

    /**
     * Fetch and send the one destination the page asked for, when its content kind
     * is one the explorer relays.
     *
     * @returns {boolean} true when the response has been sent, false when the URL
     *          named no kind this endpoint relays
     */
    async relayContent(parsed, res, expectedHash = null){
        const ext  = String(path.extname(parsed.pathname)).replace('.','').toLowerCase();
        const release = (res && typeof res.holdSlot === 'function') ? res.holdSlot() : () => {};
        // The literal-hostname blocklist only catches IPs in the URL; a domain whose
        // DNS record points at a private address (or rebinds) would sail past it.
        // ssrfSafeLookup validates the address axios actually connects to, closing
        // the TOCTOU window between a separate re-resolution check and the connection.
        const opts = { ...ssrfGuard.directEgressOptions(),
                       timeout: 5000, maxContentLength: 5 * 1024 * 1024, maxRedirects: 0,
                       signal: ssrfGuard.egressSignal(RELAY_DEADLINE_MS, relayClientSignal(res)),
                       lookup: this.ssrfSafeLookup.bind(this) };

        try {
            // JSON files and the exact extensionless gateway forms the token page emits.
            const hostname      = parsed.hostname.toLowerCase();
            const isArweave     = hostname === 'arweave.net';
            const isIpfs        = hostname === 'ipfsc.crystalsuite.com' && ext === '';
            const isInscription = hostname === 'inscription-decoder.vercel.app' &&
                parsed.pathname === '/api/image' && parsed.searchParams.get('type') === 'json' &&
                /^[0-9a-f]{64}$/i.test(String(parsed.searchParams.get('tx') || ''));
            if(ext=='json' || isArweave || isIpfs || isInscription){
                const requestOpts = expectedHash ? { ...opts, responseType: 'arraybuffer' } : opts;
                let response = await axios.get(parsed.href, requestOpts);
                if(!this.util.isNull(response.data)){
                    let data = response.data;
                    if(expectedHash){
                        const body = Buffer.isBuffer(data) ? data : Buffer.from(data);
                        const digest = crypto.createHash('sha256').update(body).digest('hex');
                        if(digest !== expectedHash){
                            res.status(502).json({ error: 'Token metadata integrity mismatch', code: 'RELAY_HASH_MISMATCH' });
                            return true;
                        }
                        data = JSON.parse(body.toString('utf8'));
                    }
                    res.type('json').send(this.util.jsonStringify(data));
                    return true;
                }
            }

            // PNG images, handed back base64-encoded for the page to embed.
            if(ext=='png'){
                let response    = await axios.get(parsed.href, { ...opts, responseType: 'arraybuffer' });
                const body      = Buffer.isBuffer(response.data) ? response.data : Buffer.from(response.data);
                let base64Image = body.toString('base64');
                res.send(base64Image);
                return true;
            }

            // No kind this endpoint relays.
            return false;
        } finally {
            release();
        }
    }
}

module.exports = { methods: RelayEgress.prototype, useHostBindings };
