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
 * XChain Explorer - /api/status
 *
 * One part of src/db/readers/entities.js (the entry composes it through
 * composeReaderParts). The one read that answers for every served coin at
 * once: indexed tip, decoder tip, supply, per-coin availability and the
 * freshness verdict that decides whether a coin is listed at all.
 * The assembled report is shared for up to two seconds, so every field may
 * reflect database and decoder state at most that much older than a cold read.
 *
 * It is alone in a part because it is the only reader that fans out across
 * coins rather than reading one entity, so it reaches the decoder and the
 * fail-closed staleness gate that no other entity read touches.
 *
 * Authored as a class body whose prototype is exported, like every other
 * family under src/db/: `this` is the Database instance at call time, and the
 * methods reach Database.prototype non-enumerable, by descriptor.
 *
 ********************************************************************/

'use strict';

const DecoderConnector = require('../../../connectors/decoder.js');
const IndexerConnector = require('../../../connectors/indexer.js');
const { staleFailClosed } = require('../../shared.js');
const { listAnyCoinItemsAtTip } = require('./list_item_gates.js');
const { statusMeasurementFields } = require('./status_fields.js');
const { readIndexerBarrierDeadline } = require('./status_indexer_health.js');

// The /status report before any coin has been measured. A module function rather
// than a method: Database.prototype carries the family's public readers and
// nothing else, so a cut made for length adds no name to it. Same for the five
// below.
function statusReportSkeleton(coinConfigs, hubFetchedAtMs){
    return Object.assign({
        supported:       coinConfigs['COIN_SUPPORTED'],
        // Copied, not aliased: the staleness gate below deletes stale coins from
        // this map and must not mutate the shared hub-config object.
        available:       Object.assign({}, coinConfigs['COIN_AVAILABLE']),
        hub_config_fetched_at:  (hubFetchedAtMs != null) ? new Date(hubFetchedAtMs).toISOString() : null,
        hub_config_age_seconds: (hubFetchedAtMs != null) ? Math.floor((Date.now() - hubFetchedAtMs) / 1000) : null,
        last_block:      {},
        last_block_time: {},
        // Per coin: address LIST items accept any configured coin at the tip.
        list_any_coin_items: {},
    }, statusMeasurementFields());
}

// Where the indexer and the decoder each stand for one coin, and the gap between
// them.
async function measureIndexerPosition(db, data, coin){
    // /status is a health endpoint: a DB read now throws on failure
    // (M-4), but here we must still return the rest of the report
    // rather than 500 the whole thing, so a failed per-coin read
    // degrades to null for that coin (the outage is exactly what an
    // operator is checking status to see). Other endpoints let the
    // throw bubble to a 5xx.
    try {
        // Indexer position per coin: highest block index processed and its
        // block_time.
        let [lastBlock, lastBlockTime, decoderTip] = await Promise.all([
            db.getMaxBlockIndex({ coin, data: {} }),
            db.getMaxBlockTime({ coin, data: {} }),
            db.getDecoderTip({ coin, data: {} })
        ]);
        data.last_block[coin]      = lastBlock;
        data.last_block_time[coin] = lastBlockTime;
        // Decoder tip (decoder's highest processed block) and the gap to the
        // indexer. decoder_tip can be null when the decoder DB is
        // unreachable/unknown; decoder_lag_blocks is then null too. Clamp to
        // >= 0: the indexer reads from the decoder so it can never lead the
        // decoder's tip.
        data.decoder_tip[coin]        = decoderTip;
        data.decoder_lag_blocks[coin] = (decoderTip === null) ? null : Math.max(0, decoderTip - data.last_block[coin]);
    } catch (e) {
        data.last_block[coin]         = null;
        data.last_block_time[coin]    = null;
        data.decoder_tip[coin]        = null;
        data.decoder_lag_blocks[coin] = null;
    }
}

// The age of a coin's newest indexed block, and how far ahead of this host's clock
// it is dated, as two non-negative fields.
function measureTipAge(data, coin, nowSec, tipSec){
    // Split the signed difference into two non-negative fields. The raw
    // subtraction went negative whenever a tip was dated ahead of this
    // host's clock, and a negative age passes every "older than X"
    // comparison a consumer writes, so a genuinely frozen coin read as
    // fresher than fresh. Age clamps at 0 and the skew is published
    // separately rather than being thrown away.
    let tipDelta = (Number.isFinite(Number(tipSec)) && Number(tipSec) > 0)
                        ? (nowSec - Number(tipSec)) : null;
    data.tip_age_seconds[coin]    = (tipDelta === null) ? null : Math.max(0, tipDelta);
    data.tip_future_seconds[coin] = (tipDelta === null) ? null : Math.max(0, -tipDelta);
}

// WHY a coin's indexer trails, read off the stamp of the block it is waiting on.
async function measureIndexerState(db, data, coin, nowSec, coinConfigs){
    // Why the indexer is behind, not just that it is. A chain whose
    // timestamps are systematically future-dated (Bitcoin testnet4 rides
    // the 20-minute min-difficulty rule, stamping each block ~1201s after
    // its parent) makes the indexer hold every block until wall clock
    // reaches that block's OWN stamp. From outside that is
    // indistinguishable from a wedge, and it was misread as one. The
    // deciding value is the NEXT block's stamp: if it is still in the
    // future, no healthy node anywhere could have committed it yet.
    data.next_block_time[coin]            = null;
    data.next_block_future_seconds[coin]  = null;
    data.indexer_wait_clears_at[coin]     = null;
    data.indexer_state[coin]              = null;
    let lag = data.decoder_lag_blocks[coin];
    if (lag === 0) {
        data.indexer_state[coin] = 'live';
    } else if (lag !== null && Number.isFinite(Number(data.last_block[coin]))) {
        let nextTime = await db.getDecoderBlockTime({ coin, data: {} }, Number(data.last_block[coin]) + 1);
        data.next_block_time[coin] = nextTime;
        if (nextTime !== null) {
            let ahead = nextTime - nowSec;
            data.next_block_future_seconds[coin] = Math.max(0, ahead);
            if (ahead > 0) {
                // Waiting by consensus, and we can say exactly when it ends.
                data.indexer_state[coin]          = 'future_block_wait';
                data.indexer_wait_clears_at[coin] = new Date(nextTime * 1000).toISOString();
            } else {
                // The next block is admissible NOW and still uncommitted. A
                // slow indexer and one holding this block on an oracle-sync
                // barrier intentionally share the same public state.
                data.indexer_state[coin] = 'behind';
                let parsed = coinCodeParser(coinConfigs)(coin);
                let url = IndexerConnector.resolveIndexerUrl(parsed ? parsed.coin : null,
                                                              parsed ? parsed.network : null);
                data.indexer_wait_clears_at[coin] = await readIndexerBarrierDeadline(db, url);
            }
        }
    }
}

// Everything /status measures for one coin this instance actually holds a pool for.
async function measureCoinStatus(db, data, coin, coinConfigs){
    let nowSec, tipSec;
    let [halted] = await Promise.all([
        db.getReplicaHaltStatus(coin),
        (async () => {
            await measureIndexerPosition(db, data, coin);
            data.list_any_coin_items[coin] = listAnyCoinItemsAtTip(coinConfigs, coin, data.last_block[coin]);
            // Flag a frozen replica: a coin whose newest indexed block has aged past
            // its threshold reads `stale`, so a consumer cannot mistake a 55-hour-old
            // tip for live data. Only coins this instance actually MEASURED are gated;
            // a coin with no pool here is the "supported but not configured" case.
            nowSec = Math.floor(Date.now() / 1000);
            tipSec = data.last_block_time[coin];
            measureTipAge(data, coin, nowSec, tipSec);
            await measureIndexerState(db, data, coin, nowSec, coinConfigs);
        })()
    ]);
    // Same verdict as db.getCoinFreshness: an active replica halt is stale
    // even while the tip is young, so /status agrees with the header, the WS
    // marker and the opt-in 503.
    data.stale[coin] = db.isTipStale(coin, tipSec, nowSec) || halted === true;
    // A stale coin stays listed in `available`: it IS served, with its
    // rows annotated (see staleFailClosed). The client reads `stale`,
    // tip_age_seconds, last_block and indexer_state to draw its degraded
    // banner. Only the fail-closed opt-in still delists it, because
    // there the data routes really do answer 503.
    if (data.stale[coin] && staleFailClosed(db.configInfo)) delete data.available[coin];
    // Published beside stale too, so a consumer can tell a halt from age.
    data.replica_halted[coin] = halted;
}

// Reads a route code (BTC / TBTC / RDOGE) as a base coin plus a network, against
// the prefixes and coins the loaded config declares.
function coinCodeParser(coinConfigs){
    let prefixes = coinConfigs['COIN_PREFIXES'] || { mainnet: '', testnet: 'T', regtest: 'R' };
    let networks = coinConfigs['COIN_NETWORKS'] || {};
    return (code) => {
        code = String(code || '').toUpperCase();
        // Non-empty prefixes (T/R) first so 'TBTC' isn't read as a mainnet coin named 'TBTC'.
        for(let network in prefixes){
            let p = prefixes[network];
            if(p && code.startsWith(p)){
                let base = code.slice(p.length);
                if(networks[base]) return { coin: base, network };
            }
        }
        if(networks[code]) return { coin: code, network: 'mainnet' };
        return null;
    };
}

// Map the decoder's durable REORG_HALT state to a decoder_health value, or null.
// Parked outranks halted, and both outrank an unverified marker read. Older
// decoders that omit the checked-at field keep their own status.
function reorgHaltHealth(h){
    if(h && h.reorg_halt_parked === true) return 'reorg-halt-parked';
    if(h && h.reorg_halted === true) return 'reorg-halted';
    if(h && h.status === 'healthy' &&
        Object.prototype.hasOwnProperty.call(h, 'reorg_halt_checked_at') &&
        (h.reorg_halt_checked_at === null || h.reorg_halt_checked_at === undefined))
        return 'reorg-halt-unverified';
    return null;
}

// One coin's chain-visibility reading, from the decoder's own health() call.
async function measureDecoderHealth(db, data, code, parseCode){
    data.chain_tip[code]        = null;
    data.chain_lag_blocks[code] = null;
    let parsed = parseCode(code);
    // Per-chain endpoint from the loaded config first (setupConnectionPools),
    // so a hub-provisioned deployment reports real chain_tip / chain_lag_blocks
    // without nine DECODER_API_URL_<COIN>_<NETWORK> env vars; the specific env
    // var still overrides it, the generic one is still the last resort.
    let url    = DecoderConnector.resolveDecoderUrl(
                    parsed ? parsed.coin    : null,
                    parsed ? parsed.network : null,
                    (db.decoderApiUrl || {})[code] || null);
    if(!url){
        data.decoder_health[code] = 'unconfigured';
        return;
    }
    let reading = await readDecoderHealth(db, url);
    if(reading.err){
        data.decoder_health[code] = DecoderConnector.isRateLimited(reading.err) ? 'rate-limited' : 'unreachable';
        return;
    }
    applyDecoderHealth(data, code, reading.h);
}

// How long one decoder health() reading answers every /status request, and how
// long a good reading may stand in for a throttled (429) one. The explorer is a
// single source IP to each decoder, whose per-IP limit (100/min by default) is
// shared by every explorer client, so /status must cost a bounded number of
// decoder calls however often it is polled. db.decoderHealthCacheMs overrides
// the window.
const DECODER_HEALTH_CACHE_MS = 5000;
const DECODER_HEALTH_LAST_GOOD_MS = 120000;

function decoderHealthCacheMs(db){
    let v = Number(db.decoderHealthCacheMs);
    return (db.decoderHealthCacheMs != null && Number.isFinite(v) && v >= 0) ? v : DECODER_HEALTH_CACHE_MS;
}

// One health() reading per decoder URL per cache window, shared by concurrent
// requests while it is in flight. Settles to { h } or { err }, never rejects. A
// 429 is answered with the last good reading while it is young enough, so a
// throttled explorer keeps reporting what it last saw rather than an outage.
function readDecoderHealth(db, url){
    let cache = db._decoderHealthCache || (db._decoderHealthCache = new Map());
    let now = Date.now(), hit = cache.get(url);
    if(hit && (hit.pending || now - hit.t < decoderHealthCacheMs(db))) return hit.outcome;
    let entry = { t: now, pending: true, lastGood: hit ? hit.lastGood : null };
    entry.outcome = new DecoderConnector(url).health().then(
        (h) => { entry.lastGood = { h, at: Date.now() }; return { h }; },
        (err) => {
            let good = entry.lastGood;
            if(DecoderConnector.isRateLimited(err) && good && Date.now() - good.at < DECODER_HEALTH_LAST_GOOD_MS) return { h: good.h };
            return { err };
        }).then((reading) => { entry.pending = false; entry.t = Date.now(); return reading; });
    cache.set(url, entry);
    return entry.outcome;
}

// Publish one decoder health() reply as the coin's chain_tip, chain_lag_blocks
// and decoder_health.
function applyDecoderHealth(data, code, h){
    // node_height_stale is set by the decoder when its coin-node RPC
    // has not refreshed for 2x the normal poll interval, meaning the
    // cached tip is frozen. In that state chain_tip and chain_lag_blocks
    // are misleading (lag reads as 0 while the chain may be advancing),
    // so we null them out and override health to 'node-stale' to make
    // the outage visible on the /status page.
    let tipStale = h && h.node_height_stale === true;
    // A decoder that has never completed getblockchaininfo reports
    // chainTipBlock -1 and a negative blockLag (its -1 tip sentinel),
    // and node_height_stale stays false because it never had a tip to
    // freeze. Publish unknown as null: a -1 tip is not a height, and
    // clamping the negative lag to 0 would read as "at the tip" for a
    // decoder that cannot see the chain. Prefer the decoder's own
    // null-when-unknown lag_blocks; fall back to blockLag for decoders
    // that predate it, treating a negative value as unknown.
    let tip = (h && !tipStale && typeof h.chainTipBlock === 'number' && h.chainTipBlock >= 0) ? h.chainTipBlock : null;
    let lag = null;
    if(h && !tipStale){
        if(Object.prototype.hasOwnProperty.call(h, 'lag_blocks')){
            lag = (typeof h.lag_blocks === 'number') ? h.lag_blocks : null;
        } else if(typeof h.blockLag === 'number' && h.blockLag >= 0){
            lag = h.blockLag;
        }
    }
    data.chain_tip[code]        = tip;
    data.chain_lag_blocks[code] = lag;
    data.decoder_health[code]   = reorgHaltHealth(h) || (tipStale ? 'node-stale' : ((h && h.status) ? h.status : 'unreachable'));
}

// The chain->decoder slice for every advertised coin, in parallel.
async function measureChainVisibility(db, data, coinConfigs, available){
    // Chain->decoder slice the DB fields can't see (a decoder stalled behind
    // its node still shows decoder_lag_blocks=0): per coin, best-effort via the
    // decoder's health() (see measureDecoderHealth), in parallel, bounded by the
    // connector timeout so /status stays responsive.
    data.chain_tip        = {};
    data.chain_lag_blocks = {};
    data.decoder_health   = {};
    let parseCode = coinCodeParser(coinConfigs);
    await Promise.all(Object.keys(available).map((code) => measureDecoderHealth(db, data, code, parseCode)));
}

// A coin past its deadline degrades to the nulls a failed read gives.
const STATUS_COIN_DEADLINE_MS = 8000;
const STATUS_RESULT_CACHE_MS = 2000;
async function measureCoinWithDeadline(db, data, coin, coinConfigs, deadlineMs){
    let timer;
    // Measure into a private copy of this coin's slice and publish it only if the
    // coin finishes in time. A measurement that outlives its deadline keeps running
    // (it cannot be cancelled) but writes only into the discarded copy, so it can
    // never rewrite fields the deadline already nulled, nor touch a returned report.
    let scratch = {};
    for (let k of ['available', 'last_block', 'last_block_time', 'list_any_coin_items', ...Object.keys(statusMeasurementFields())])
        scratch[k] = Object.assign({}, data[k]);
    let work = measureCoinStatus(db, scratch, coin, coinConfigs).then(() => false);
    work.catch(() => {});
    let late = new Promise((resolve) => { timer = setTimeout(() => resolve(true), deadlineMs); });
    let timedOut = await Promise.race([work, late]);
    clearTimeout(timer);
    if (!timedOut) {
        for (let k of Object.keys(scratch)) {
            if (Object.prototype.hasOwnProperty.call(scratch[k], coin)) data[k][coin] = scratch[k][coin];
            else delete data[k][coin];
        }
        return;
    }
    for (let k of ['last_block', 'last_block_time', 'decoder_tip', 'decoder_lag_blocks']) data[k][coin] = null;
    // A coin whose measurement was abandoned was never shown to be fresh, so it
    // reads stale (the verdict getCoinFreshness gives a read that hit the DB
    // deadline) and is delisted under the fail-closed opt-in, exactly as a
    // measured stale coin is. The halt state could not be determined: null.
    data.stale[coin] = true;
    data.replica_halted[coin] = null;
    if (staleFailClosed(db.configInfo)) delete data.available[coin];
}

async function buildStatus(db, config){
    let coinConfigs = await db.configInfo.getConfig();
    // Age of the explorer's last successful hub-config fetch. The explorer caches hub
    // config (in memory + on disk) and serves it even when the hub is unreachable, so a
    // climbing age here is the only signal that the served hub-derived config is stale.
    // null until the first successful fetch. getHubConfigFetchedAt may be absent against
    // an older config module; guard so /status never throws on the lookup.
    let hubFetchedAtMs = (typeof db.configInfo.getHubConfigFetchedAt === 'function')
                            ? db.configInfo.getHubConfigFetchedAt()
                            : null;
    let data = statusReportSkeleton(coinConfigs, hubFetchedAtMs);
    let available = coinConfigs['COIN_AVAILABLE'] || {};
    // Coins run in parallel, each under a deadline: one coin's unreachable DB
    // must not stall the route (one deadline at most, never the sum).
    let deadlineMs = Number(db.statusCoinDeadlineMs) > 0 ? Number(db.statusCoinDeadlineMs) : STATUS_COIN_DEADLINE_MS;
    let coins = Object.keys(available)
        .filter((coin) => db.pools && db.pools[coin] && db.pools[coin].pool);
    await Promise.all([
        Promise.all(coins.map((coin) => measureCoinWithDeadline(db, data, coin, coinConfigs, deadlineMs))),
        measureChainVisibility(db, data, coinConfigs, available)
    ]);
    return [data];
}

function readCachedStatus(db, config){
    let now = Date.now(), hit = db.statusResultCache;
    let failClosed = Boolean(db.configInfo.env && db.configInfo.env.EXPLORER_STALE_FAIL_CLOSED === '1');
    let cacheMs = (db.indexerHealthCacheMs === 0 || db.decoderHealthCacheMs === 0) ? 0 : STATUS_RESULT_CACHE_MS;
    if(hit && hit.pools === db.pools && hit.failClosed === failClosed &&
       (hit.pending || (cacheMs > 0 && now - hit.t < cacheMs))) return hit.outcome;
    let entry = { t: now, pending: true, pools: db.pools, failClosed };
    entry.outcome = buildStatus(db, config).then(
        (rows) => { entry.pending = false; entry.t = Date.now(); return rows; },
        (err) => { if(db.statusResultCache === entry) db.statusResultCache = null; throw err; });
    db.statusResultCache = entry;
    return entry.outcome;
}

class EntityStatusReaders {
    async getStatus(config){
        return readCachedStatus(this, config);
    }
}

module.exports = EntityStatusReaders.prototype;
