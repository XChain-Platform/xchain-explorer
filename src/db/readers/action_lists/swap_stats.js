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
 * XChain Explorer - swap landing statistics
 *
 * Provides one prototype part composed by src/db/readers/action_lists.js.
 *
 ********************************************************************/

'use strict';

const { statsReadiness } = require('../../stats_read_model.js');
const { readStatsCounts, readTopCounts } = require('../../stats_counts.js');

const STATES = ['open', 'cancelling', 'expiring', 'complete', 'cancelled',
    'expired', 'invalid', 'unknown'];
const LIVE_IDS_SQL = `SELECT entity_id FROM stats_members
    WHERE scope='swap' AND state IN ('open', 'cancelling', 'expiring')
    ORDER BY entity_id ASC`;
const LATEST_MATCH_SQL = `SELECT m.action_index, b1.block_index, b1.block_time,
        m.give_action_index, m.get_action_index, c1.coin AS give_coin,
        k1.tick AS give_tick, m.give_amount, c2.coin AS get_coin,
        k2.tick AS get_tick, m.get_amount, sg.give_ownership,
        sg.get_ownership, mm.memo
    FROM swap_matches m
    INNER JOIN actions a1 ON (a1.action_index=m.action_index)
    INNER JOIN blocks b1 ON (b1.block_index=a1.block_index)
    INNER JOIN index_statuses s1 ON (s1.id=m.status_id)
    LEFT JOIN index_coins c1 ON (c1.id=m.give_coin_id)
    LEFT JOIN index_coins c2 ON (c2.id=m.get_coin_id)
    LEFT JOIN index_tickers k1 ON (k1.id=m.give_tick_id)
    LEFT JOIN index_tickers k2 ON (k2.id=m.get_tick_id)
    LEFT JOIN swaps sg ON (sg.action_index=m.give_action_index)
    LEFT JOIN index_memos mm ON (mm.id=sg.memo_id)
    WHERE s1.status='valid' ORDER BY m.action_index DESC LIMIT 1`;

function marks(length){ return new Array(length).fill('?').join(','); }
function number(value){ const parsed = Number(value || 0); return Number.isFinite(parsed) ? parsed : 0; }
function nullableNumber(value){ return value == null ? null : number(value); }
function indexCompare(left, right){ const a = BigInt(String(left)), b = BigInt(String(right));
    return a === b ? 0 : (a < b ? -1 : 1); }

async function readCounts(db, config){
    return readStatsCounts(db, config, { scopes: ['swap_state'], pairs: [
        { scope: 'total', bucket: 'swaps' },
        { scope: 'total', bucket: 'swap_matches' }
    ] });
}

async function readPairs(db, config){
    return readTopCounts(db, config,
        { scope: 'swap_pair', limit: 5, ties: 'last_index' });
}

async function readLiveIds(db, config){
    const rows = await db.doQuery(config, LIVE_IDS_SQL) || [];
    return rows.map(row => String(row.entity_id));
}

function expirySql(ids){
    const placeholders = marks(ids.length);
    return `SELECT m.action_index,
            COALESCE(e2.expiration, m.expiration) AS effective_expiration
        FROM swaps m
        LEFT JOIN (SELECT e.swap_action_index, MAX(e.action_index) AS last_edit
            FROM swap_edits e
            INNER JOIN index_statuses es ON (es.id=e.status_id)
            WHERE es.status='valid' AND e.expiration IS NOT NULL
                AND e.swap_action_index IN (${placeholders})
            GROUP BY e.swap_action_index) le ON (le.swap_action_index=m.action_index)
        LEFT JOIN swap_edits e2 ON (e2.action_index=le.last_edit)
        WHERE m.action_index IN (${placeholders})`;
}

async function readNextExpiry(db, config, ids, now){
    if(ids.length === 0) return null;
    const rows = await db.doQuery(config, expirySql(ids), ids.concat(ids)) || [];
    const eligible = rows.filter(row => row.effective_expiration != null &&
        number(row.effective_expiration) >= now);
    eligible.sort((left, right) => number(left.effective_expiration) -
        number(right.effective_expiration) || indexCompare(left.action_index, right.action_index));
    if(!eligible.length) return null;
    return { action_index: String(eligible[0].action_index),
        expiration: number(eligible[0].effective_expiration) };
}

async function readLatestMatch(db, config){
    const rows = await db.doQuery(config, LATEST_MATCH_SQL) || [];
    if(!rows.length) return null;
    const row = rows[0];
    return { action_index: String(row.action_index), block_index: number(row.block_index),
        block_time: number(row.block_time), give_action_index: String(row.give_action_index),
        get_action_index: String(row.get_action_index), give_coin: row.give_coin,
        give_tick: row.give_tick, give_amount: String(row.give_amount), get_coin: row.get_coin,
        get_tick: row.get_tick, get_amount: String(row.get_amount),
        give_ownership: Number(row.give_ownership) === 1,
        get_ownership: Number(row.get_ownership) === 1, memo: row.memo == null ? null : row.memo };
}

async function readPairTimes(db, config, pairs){
    if(pairs.length === 0) return new Map();
    const ids = pairs.map(row => String(row.last_index));
    const rows = await db.doQuery(config, `SELECT a.action_index, b.block_time
        FROM actions a INNER JOIN blocks b ON (b.block_index=a.block_index)
        WHERE a.action_index IN (${marks(ids.length)})`, ids) || [];
    return new Map(rows.map(row => [String(row.action_index), nullableNumber(row.block_time)]));
}

function stateCounts(values){
    const counts = {};
    for(const state of STATES) counts[state] = number(values[state]);
    return counts;
}

function pairParts(bucket){
    const parts = String(bucket).split('\t');
    while(parts.length < 4) parts.push('');
    return parts.slice(0, 4).map(part => part === '' ? null : part);
}

function buildPairs(rows, times){
    return rows.map((row, index) => {
        const [aCoin, aTick, bCoin, bTick] = pairParts(row.bucket);
        return { rank: index + 1, a_coin: aCoin, a_tick: aTick,
            b_coin: bCoin, b_tick: bTick, swaps: number(row.value),
            last_time: times.get(String(row.last_index)) ?? null };
    });
}

function buildBody(config, now, counts, nextExpiry, latest, pairs, times, counting){
    const byState = stateCounts(counts.values.swap_state || {});
    const total = number(counts.values.total && counts.values.total.swaps);
    return { coin: String(config.coin), now,
        swaps: { total, live: byState.open + byState.cancelling + byState.expiring,
            by_state: byState }, next_expiry: nextExpiry,
        matches: { total: number(counts.values.total && counts.values.total.swap_matches),
            latest }, top_pairs: buildPairs(pairs, times), counting };
}

async function loadSwapStats(db, config){
    const now = Math.floor(Date.now() / 1000);
    const readiness = await statsReadiness(db, config, ['swap']);
    if(!readiness.ready.swap){
        const latest = await readLatestMatch(db, config);
        return { coin: String(config.coin), now, swaps: null, next_expiry: null,
            matches: { total: null, latest }, top_pairs: null, counting: readiness.counting };
    }
    const counts = await readCounts(db, config);
    const pairs = await readPairs(db, config);
    const liveIds = await readLiveIds(db, config);
    const nextExpiry = await readNextExpiry(db, config, liveIds, now);
    const latest = await readLatestMatch(db, config);
    const times = await readPairTimes(db, config, pairs);
    return buildBody(config, now, counts, nextExpiry, latest, pairs, times,
        readiness.counting);
}

function beginSwapStatsLoad(db, config, coin, key){
    const active = db._swapStatsLoads[coin];
    if(active && active.key === key) return active.promise;
    const promise = loadSwapStats(db, config).then(body => [body]);
    db._swapStatsLoads[coin] = { key, promise };
    promise.then(([body]) => {
        const current = db._swapStatsLoads[coin];
        if(current && current.promise === promise)
            db._swapStatsCache[coin] = { key, at: Date.now(), body };
    }).finally(() => {
        if(db._swapStatsLoads[coin] && db._swapStatsLoads[coin].promise === promise)
            delete db._swapStatsLoads[coin];
    }).catch(() => {});
    return promise;
}

class SwapStatsReaders {
    // Counts and pairs are stats_counts buckets; live swaps use the stats_members scope_state index.
    // The only source reads are bounded IN lists and the latest-match index walk.
    async getSwapStats(config){
        const coin = config.coin;
        const ttl = parseInt(this.configInfo.env.EXPLORER_SWAP_STATS_CACHE_MS, 10) || 60000;
        const generation = this._reorgGen && this._reorgGen[coin] || 0;
        const key = [coin, generation].join('|');
        if(!this._swapStatsCache) this._swapStatsCache = {};
        if(!this._swapStatsLoads) this._swapStatsLoads = {};
        const cached = this._swapStatsCache[coin];
        if(cached && cached.key === key && Date.now() - cached.at < ttl) return [cached.body];
        const promise = beginSwapStatsLoad(this, config, coin, key);
        if(cached && cached.key === key) return [cached.body];
        return promise;
    }
}

module.exports = SwapStatsReaders.prototype;
