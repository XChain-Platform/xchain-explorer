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
 * XChain Explorer - the fee estimate and the USD coin price
 *
 * One part of src/db/readers/health.js (the entry composes it through
 * composeReaderParts). The two reads that answer "what does this cost right
 * now": the per-coin fee estimate and the USD price of a coin.
 *
 * Both quote a number this instance did not compute, so both keep serving
 * the last good value when the source declines (a price only within the oracle's
 * age limit), which is why they sit together and apart from the tip probes that
 * must fail closed instead.
 *
 * Authored as a class body whose prototype is exported, like every other
 * family under src/db/: `this` is the Database instance at call time, and the
 * methods reach Database.prototype non-enumerable, by descriptor.
 *
 ********************************************************************/

'use strict';

// Structured logging. Cached at require time: getLogger() resolves lazily on
// every call, so this reaches the real shipper once api.js has run
// installObservability and falls through to bare console.* before that.
const { getLogger } = require('../../../observability');
const coinsRegistry = require('../../../coins');
const log = getLogger();

// The oracle's own age limit, the one the hub's getprice applies: an older round is no price.
const PRICE_MAX_AGE_S = coinsRegistry.getCoinConfig('BTC', 'mainnet').ORACLE_MAX_PRICE_AGE_HOURLY_SECONDS;
// A round is dated at its start, so one further ahead than clock drift explains is no price either.
const PRICE_MAX_AHEAD_S = 120;
const PRICE_READ_TIMEOUT_MS = 6000;

// Resolve the base mainnet symbol. The oracle only prices the real asset,
// so a request is eligible only when its route code IS the base symbol
// (mainnet): 'BTC' === 'BTC'. Testnet/regtest codes ('TBTC','RDOGE') differ.
//
// A module function rather than a method: Database.prototype carries the family's
// public readers and nothing else, so a cut made for length adds no name to it.
async function resolveMainnetPriceSymbol(db, config){
    let code = String(config.coin);
    let sym = null;
    try {
        const full  = await db.configInfo.getConfig();
        const bases = Object.keys(full['COIN_NETWORKS'] || {});   // ['BTC','LTC','DOGE']
        const b     = bases.find(c => code.endsWith(c));
        if(b && code === b) sym = b;
    } catch(e){ return null; }
    return sym;
}

// One getprice call to the hub, returning the JSON-RPC `result` for the caller to
// read. A transport or HTTP failure throws, so the caller's catch is what decides
// whether to keep serving the last good value; only a well-formed answer returns.
async function hubPriceResult(hubUrl, sym){
    const url = hubUrl.replace(/\/+$/, '') + '/';
    const res = await fetch(url, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ jsonrpc: '2.0', method: 'getprice', params: { coin_pair: sym + '/USD' }, id: 1 }),
        signal:  AbortSignal.timeout(6000)
    });
    if(!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json();
    return j && j.result;
}

// The entry's price, or null unless it is a finite positive number from a round inside the
// age limit. Every price served passes here; a missing round time is NaN and fails.
function currentPrice(entry){
    const age = entry ? Date.now() / 1000 - entry.at : NaN;
    if(!(age >= -PRICE_MAX_AHEAD_S && age <= PRICE_MAX_AGE_S)) return null;
    return entry.v > 0 && entry.v < Infinity ? entry.v : null;
}

// Read the newest finalized USD round of every base coin with one index range. A failed
// read keeps the rounds already held, and currentPrice still ages them out.
async function refreshTablePrices(db, config, table, entry){
    const pairs = coinsRegistry.ALLOWED_COINS.map(coin => coin + '/USD');
    try {
        const rows = await db.doQuery(config, `SELECT coin_pair, price, block_timestamp
                    FROM ${table}
                    WHERE coin_pair IN (${pairs.map(() => '?').join(',')})
                        AND status = 'finalized'
                        AND block_timestamp >= ?
                    ORDER BY block_timestamp DESC, round_number DESC`,
            [...pairs, Math.floor(Date.now() / 1000) - PRICE_MAX_AGE_S], null,
            { suppressErrorLog: true, timeoutMs: PRICE_READ_TIMEOUT_MS });
        const prices = {};
        for(const row of rows){
            const round = { v: String(row.price), at: Number(row.block_timestamp) };
            if(!prices[row.coin_pair] && currentPrice(round)) prices[row.coin_pair] = round;
        }
        entry.prices = prices;
    } catch(e){
        log.warn('COIN_PRICE_TABLE_UNAVAILABLE', { coin: config.coin, err: e && e.message ? e.message : e });
    }
    entry.t = Date.now();
}

// The price from the co-located price_snapshots table, or null. Coins that share a table
// share its cache entry, so one statement per refresh serves all of them and every caller.
async function tablePriceUsd(db, config, sym, ttl){
    let table;
    try { table = db.oracleMirrorSource(config, 'price_snapshots').table; }
    catch(e){ return null; }
    const { host, port } = db.checkpointDb[config.coin];
    const key = [host, port, table].join(' ');
    db._priceTableCache = db._priceTableCache || {};
    const entry = db._priceTableCache[key] = db._priceTableCache[key] || { t: 0, prices: {}, load: null };
    if(!entry.load && Date.now() - entry.t >= ttl)
        entry.load = refreshTablePrices(db, config, table, entry).finally(() => { entry.load = null; });
    await entry.load;
    return currentPrice(entry.prices[sym + '/USD']);
}

class HealthPriceReaders {
    // Suggested fee tiers (sat/vByte) for this coin, fetched from its encoder's
    // `estimatefee` JSON-RPC method (which reads the node's estimatesmartfee).
    // The explorer is DB-only and can't reach a node, so it asks the encoder.
    // Endpoint comes from ENCODER_URL (e.g. https://encoder.xchain.io); the coin
    // path is appended (.../{COIN}/). Result is cached per coin for FEE_CACHE_MS
    // (default 60s) so the coin homepage doesn't trigger a node RPC on every hit.
    // Returns a conservative {low:1,medium:2,high:3} fallback when no encoder is
    // configured or it's unreachable.
    async getFeeEstimate(config) {
        const fallback = { low: 1, medium: 2, high: 3 };
        const base = this.configInfo.env.ENCODER_URL;
        if(!base) return fallback;
        const code = config.coin;
        const ttl  = parseInt(this.configInfo.env.FEE_CACHE_MS, 10) || 60000;
        const now  = Date.now();
        this._feeCache = this._feeCache || {};
        const hit = this._feeCache[code];
        if(hit && (now - hit.t) < ttl) return hit.v;
        try {
            const url = base.replace(/\/+$/, '') + '/' + encodeURIComponent(code) + '/';
            const res = await fetch(url, {
                method:  'POST',
                headers: { 'Content-Type': 'application/json' },
                body:    JSON.stringify({ jsonrpc: '2.0', method: 'estimate_fee', id: 1 }),
                signal:  AbortSignal.timeout(6000)
            });
            if(!res.ok) throw new Error('HTTP ' + res.status);
            const j = await res.json();
            const f = j && j.result;
            if(f && f.low != null && f.medium != null && f.high != null){
                const v = { low: Number(f.low), medium: Number(f.medium), high: Number(f.high) };
                this._feeCache[code] = { t: now, v };
                return v;
            }
            throw new Error('malformed estimatefee response');
        } catch(e){
            log.warn('FEE_ESTIMATE_UNAVAILABLE', { method: 'getFeeEstimate', code, err: e && e.message ? e.message : e });
            // Reuse a prior good value if we have one; otherwise the safe fallback.
            return (hit && hit.v) || fallback;
        }
    }

    // Live USD price for this coin: the newest finalized oracle round in the
    // co-located price_snapshots table, else the xchain-hub's `getprice` JSON-RPC
    // at HUB_URL (e.g. http://127.0.0.1:10000), else null. The explorer has no
    // market feed of its own. Cached for PRICE_CACHE_MS (default 60s) so the coin
    // homepage doesn't read either on every request, and never served past
    // PRICE_MAX_AGE_S. Only mainnet BTC/LTC/DOGE have an oracle market;
    // testnet/regtest route codes (TBTC, RDOGE, …) have no market, so this returns
    // null and getNetwork leaves the price out. Returns a price string
    // (8-decimal, as published) or null.
    async getCoinPriceUsd(config) {
        const sym = await resolveMainnetPriceSymbol(this, config);
        if(!sym) return null;

        const ttl = parseInt(this.configInfo.env.PRICE_CACHE_MS, 10) || 60000;
        const tablePrice = await tablePriceUsd(this, config, sym, ttl);
        if(tablePrice) return tablePrice;
        const hubUrl = this.configInfo.env.HUB_URL;
        if(!hubUrl) return null;
        const now = Date.now();
        this._priceCache = this._priceCache || {};
        const hit = this._priceCache[sym];
        const kept = currentPrice(hit);
        if(kept && (now - hit.t) < ttl) return kept;
        try {
            const r = await hubPriceResult(hubUrl, sym);
            if(r && !r.error && r.price != null){
                const fresh = { t: now, v: String(r.price), at: Number(r.block_timestamp) };
                if(!currentPrice(fresh)) throw new Error('getprice answer holds no current price');
                this._priceCache[sym] = fresh;
                this._priceStaleSince = this._priceStaleSince || {};
                delete this._priceStaleSince[sym];
                return fresh.v;
            }
            // The hub answers a well-formed verdict when it refuses to quote: a
            // stale snapshot (its reference block aged past the oracle bound, which
            // a long Bitcoin block gap does routinely) or no finalized round at all.
            // Surface that verdict as the hub wrote it; "malformed" is reserved for
            // a body the parser genuinely cannot read.
            if(r && typeof r.error === 'string' && r.error){
                if(/\bstale\b/i.test(r.error)){
                    // Expected between rounds during a long block gap, and the last
                    // good value serves up to the age limit, so log the transition once
                    // rather than every cache expiry until the next round finalizes.
                    this._priceStaleSince = this._priceStaleSince || {};
                    if(!this._priceStaleSince[sym]){
                        this._priceStaleSince[sym] = now;
                        log.info('COIN_PRICE_HUB_DECLINED', { method: 'getCoinPriceUsd', sym, err: r.error,
                            note: 'serving the last finalized value up to the age limit' });
                    }
                    return currentPrice(hit);
                }
                throw new Error('hub: ' + r.error);
            }
            throw new Error('malformed getprice response');
        } catch(e){
            log.warn('COIN_PRICE_UNAVAILABLE', { method: 'getCoinPriceUsd', sym, err: e && e.message ? e.message : e });
            // Reuse a prior good value within the age limit; otherwise null (no price).
            return currentPrice(hit);
        }
    }
}

module.exports = HealthPriceReaders.prototype;
