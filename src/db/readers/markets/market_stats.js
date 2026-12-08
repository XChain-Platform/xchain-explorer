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
 * XChain Explorer - market landing stats
 *
 * One part of src/db/readers/markets.js. Rankings walk the stats_market
 * indexes, then one IN-list statement reads the market rows for at most
 * 25 distinct ids.
 *
 * Authored as a class body whose prototype is exported. Helpers remain
 * module functions so only getMarketStats reaches Database.prototype.
 *
 ********************************************************************/

'use strict';

const { statsReadiness } = require('../../stats_read_model.js');
const { readStatsCounts, readTopCounts } = require('../../stats_counts.js');

const TIP_SQL = `SELECT b.block_index, b.block_time FROM blocks b
    ORDER BY b.block_index DESC LIMIT 1`;
const LAST_TRADE_SQL = `SELECT m.action_index, COALESCE(t1.tick, c1.coin) AS give_tick,
        COALESCE(t2.tick, c2.coin) AS get_tick, m.give_amount, m.get_amount,
        b.block_index, b.block_time
    FROM order_matches m
        INNER JOIN index_statuses s ON (s.id=m.status_id)
        INNER JOIN actions a ON (a.action_index=m.action_index)
        INNER JOIN blocks b ON (b.block_index=a.block_index)
        LEFT JOIN index_tickers t1 ON (t1.id=m.give_tick_id)
        LEFT JOIN index_tickers t2 ON (t2.id=m.get_tick_id)
        LEFT JOIN index_coins c1 ON (c1.id=m.give_coin_id)
        LEFT JOIN index_coins c2 ON (c2.id=m.get_coin_id)
    WHERE s.status='valid' ORDER BY m.action_index DESC LIMIT 1`;
const MARKET_COLUMNS = `m.id, m.tick1_id, m.tick2_id,
        COALESCE(t1.tick, c1.coin) AS tick1, COALESCE(t2.tick, c2.coin) AS tick2,
        m.tick1_price, m.tick1_bid, m.tick1_ask, m.tick1_24hr_change, m.tick1_24hr_volume,
        m.tick2_price, m.tick2_bid, m.tick2_ask, m.tick2_24hr_change, m.tick2_24hr_volume`;
const MARKET_DECIMALS = ['tick1_price', 'tick1_bid', 'tick1_ask', 'tick1_24hr_change',
    'tick1_24hr_volume', 'tick2_price', 'tick2_bid', 'tick2_ask', 'tick2_24hr_change',
    'tick2_24hr_volume'];

async function readTip(db, config){
    const rows = await db.doQuery(config, TIP_SQL) || [];
    return rows.length ? { block: Number(rows[0].block_index), time: Number(rows[0].block_time) }
        : { block: 0, time: 0 };
}

function rankingSql(marketReady){
    const legs = [];
    if(marketReady){
        legs.push(`(SELECT 'priced' AS leg, market_id FROM stats_market
            WHERE priced=1 ORDER BY market_id DESC LIMIT 10)`);
        legs.push(`(SELECT 'volume' AS leg, market_id FROM stats_market
            WHERE active=1 ORDER BY volume_num DESC, market_id DESC LIMIT 5)`);
        legs.push(`(SELECT 'movers' AS leg, market_id FROM stats_market
            WHERE active=1 AND abs_change_num > 0
            ORDER BY abs_change_num DESC, market_id DESC LIMIT 5)`);
    }
    legs.push(`(SELECT 'newest' AS leg, id AS market_id FROM markets
        ORDER BY id DESC LIMIT 5)`);
    return legs.join('\nUNION ALL\n');
}

function rankingBatchDb(db, legs){
    const requests = [];
    let resolveNewest;
    let rejectNewest;
    const newest = new Promise((resolve, reject) => {
        resolveNewest = resolve;
        rejectNewest = reject;
    });
    return { newest, query: { doQuery(config, sql, args){
        return new Promise((resolve, reject) => {
            requests.push({ config, sql, args, resolve, reject, leg: legs[requests.length] });
            if(requests.length !== legs.length) return;
            db.doQuery(config, rankingSql(true)).then(rows => {
                const ranked = rows || [];
                for(const request of requests)
                    request.resolve(ranked.filter(row => row.leg === request.leg));
                resolveNewest(ranked.filter(row => row.leg === 'newest'));
            }).catch(error => {
                for(const request of requests) request.reject(error);
                rejectNewest(error);
            });
        });
    } } };
}

async function readRankings(db, config, marketReady){
    if(!marketReady) return boards(await db.doQuery(config, rankingSql(false)) || []);
    const requests = [
        { leg: 'priced', scope: 'market_priced', limit: 10, ties: 'last_index' },
        { leg: 'volume', scope: 'market_volume', limit: 5, ties: 'last_index' },
        { leg: 'movers', scope: 'market_change', limit: 5, ties: 'last_index', from: '0' }
    ];
    const batch = rankingBatchDb(db, requests.map(request => request.leg));
    const pending = requests.map(request => readTopCounts(batch.query, config, {
        scope: request.scope, limit: request.limit, ties: request.ties,
        from: request.from === undefined ? null : request.from
    }));
    const lists = await Promise.all(pending.concat(batch.newest));
    return {
        priced: lists[0], volume: lists[1], movers: lists[2], newest: lists[3]
    };
}

async function readMarketRows(db, config, ids){
    if(!ids.length) return [];
    const sql = `SELECT ${MARKET_COLUMNS}
        FROM markets m
            LEFT JOIN index_tickers t1 ON (t1.id=m.tick1_id)
            LEFT JOIN index_tickers t2 ON (t2.id=m.tick2_id)
            LEFT JOIN index_coins c1 ON (c1.id=m.coin1_id)
            LEFT JOIN index_coins c2 ON (c2.id=m.coin2_id)
        WHERE m.id IN (${ids.map(() => '?').join(',')})`;
    return await db.doQuery(config, sql, ids) || [];
}

function decimal(db, value){
    if(value === null || value === undefined || value === '') return '0';
    return String(db.util.plainDecimal(String(value)));
}

function marketEntry(db, row){
    const plain = { ...row };
    for(const column of MARKET_DECIMALS) plain[column] = decimal(db, row[column]);
    return {
        id: Number(plain.id),
        tick1: String(plain.tick2),
        tick2: String(plain.tick1),
        price: plain.tick2_price,
        bid: plain.tick2_bid,
        ask: plain.tick2_ask,
        change_24h: plain.tick2_24hr_change,
        volume_24h: plain.tick1_24hr_volume
    };
}

function rankedEntries(board, entries){
    const byId = new Map(entries.map(entry => [entry.id, entry]));
    const out = [];
    for(const row of board){
        const entry = byId.get(Number(row.market_id));
        if(entry) out.push({ rank: out.length + 1, ...entry });
    }
    return out;
}

function matchingEntry(entries, trade){
    return entries.find(entry =>
        (entry.tick1 === trade.give_tick && entry.tick2 === trade.get_tick) ||
        (entry.tick2 === trade.give_tick && entry.tick1 === trade.get_tick));
}

function lastTrade(db, row, entries){
    if(!row) return null;
    const entry = matchingEntry(entries, row);
    const reverse = Boolean(entry && row.give_tick === entry.tick2);
    const price = reverse ? db.util.getPrice(row.give_amount, row.get_amount)
        : db.util.getPrice(row.get_amount, row.give_amount);
    return {
        market_id: entry ? entry.id : null,
        tick1: entry ? entry.tick1 : String(row.give_tick),
        tick2: entry ? entry.tick2 : String(row.get_tick),
        type: reverse ? 'sell' : 'buy',
        price: decimal(db, price),
        amount: decimal(db, reverse ? row.get_amount : row.give_amount),
        action_index: Number(row.action_index),
        block_index: Number(row.block_index),
        block_time: Number(row.block_time)
    };
}

function countValue(counts, bucket){
    return Number(counts.values.total && counts.values.total[bucket] || 0);
}

async function readCounts(db, config, ready){
    const pairs = [];
    if(ready.market) for(const bucket of ['markets', 'markets_priced', 'markets_active',
        'markets_native_volume_24h']) pairs.push({ scope: 'total', bucket });
    if(ready.order) pairs.push({ scope: 'total', bucket: 'order_matches' });
    if(!pairs.length) return { values: {} };
    const literalDb = {
        doQuery: async (unused, sql, args) => {
            let offset = 0;
            const text = String(sql).replace(/\?/g, () => {
                const value = String(args[offset++]).replace(/'/g, "''");
                return "'" + value + "'";
            });
            if(offset !== args.length) throw new Error('stats counter argument mismatch');
            return await db.doQuery(config, text);
        }
    };
    return await readStatsCounts(literalDb, config, { pairs });
}

function boards(rows){
    const result = { priced: [], volume: [], movers: [], newest: [] };
    for(const row of rows || []) if(result[row.leg]) result[row.leg].push(row);
    return result;
}

async function loadMarketStats(db, config){
    const readiness = await statsReadiness(db, config, ['market', 'order']);
    const tip = await readTip(db, config);
    const counts = await readCounts(db, config, readiness.ready);
    const ranked = await readRankings(db, config, readiness.ready.market);
    const trades = await db.doQuery(config, LAST_TRADE_SQL) || [];
    const ids = Array.from(new Set([].concat(ranked.priced, ranked.volume, ranked.movers,
        ranked.newest).map(row => Number(row.market_id))));
    const entries = (await readMarketRows(db, config, ids)).map(row => marketEntry(db, row));
    const marketReady = readiness.ready.market;
    return {
        coin: String(config.coin), tip,
        markets_total: marketReady ? countValue(counts, 'markets') : null,
        priced_total: marketReady ? countValue(counts, 'markets_priced') : null,
        active_24h_total: marketReady ? countValue(counts, 'markets_active') : null,
        fills_total: readiness.ready.order ? countValue(counts, 'order_matches') : null,
        native_volume_24h: marketReady ? decimal(db,
            counts.values.total && counts.values.total.markets_native_volume_24h) : null,
        top_volume: marketReady ? rankedEntries(ranked.volume, entries) : null,
        movers: marketReady ? rankedEntries(ranked.movers, entries) : null,
        priced: marketReady ? rankedEntries(ranked.priced, entries) : null,
        newest: rankedEntries(ranked.newest, entries),
        last_trade: lastTrade(db, trades[0], entries),
        counting: readiness.counting.slice().sort()
    };
}

class MarketStatsReaders {
    // Market landing counters and rankings. The rankings read the stats_market
    // indexes, and one IN-list statement reads the market rows for at most 25 ids.
    // One shared promise collapses simultaneous cold requests.
    async getMarketStats(config){
        const coin = config.coin;
        const ttl = parseInt(this.configInfo.env.EXPLORER_MARKET_STATS_CACHE_MS, 10) || 60000;
        const key = [coin, this._reorgGen[coin] || 0].join('|');
        if(!this._marketStatsCache) this._marketStatsCache = {};
        if(!this._marketStatsLoads) this._marketStatsLoads = {};
        const cached = this._marketStatsCache[coin];
        if(cached && cached.key === key && Date.now() - cached.at < ttl)
            return [cached.body];
        const active = this._marketStatsLoads[coin];
        if(active && active.key === key) return active.promise;
        const promise = loadMarketStats(this, config).then(body => {
            this._marketStatsCache[coin] = { key, at: Date.now(), body };
            return [body];
        });
        this._marketStatsLoads[coin] = { key, promise };
        try {
            return await promise;
        } finally {
            if(this._marketStatsLoads[coin] && this._marketStatsLoads[coin].promise === promise)
                delete this._marketStatsLoads[coin];
        }
    }
}

module.exports = MarketStatsReaders.prototype;
