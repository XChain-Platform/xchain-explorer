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
 * XChain Explorer - order statistics reader
 *
 * Provides one prototype part composed by src/db/readers/action_lists.js.
 *
 ********************************************************************/

'use strict';

const { statsReadiness } = require('../../stats_read_model.js');
const { readStatsCounts, readTopCounts } = require('../../stats_counts.js');

const ORDER_TIMES_SQL = `SELECT
    (SELECT b1.block_time FROM orders m
        INNER JOIN actions a1 ON (a1.action_index=m.action_index)
        INNER JOIN blocks b1 ON (b1.block_index=a1.block_index)
        ORDER BY m.action_index ASC LIMIT 1) AS first_time,
    (SELECT b1.block_time FROM orders m
        INNER JOIN actions a1 ON (a1.action_index=m.action_index)
        INNER JOIN blocks b1 ON (b1.block_index=a1.block_index)
        ORDER BY m.action_index DESC LIMIT 1) AS last_time`;

const STATES = Object.freeze([
    'open', 'cancelling', 'expiring', 'complete', 'expired', 'cancelled', 'invalid', 'unknown'
]);
const MATCHES = Object.freeze([
    'instant_settled', 'coinpay_settled', 'coinpay_waiting', 'coinpay_expired', 'other'
]);

function monday(time){
    const day = Math.floor(Number(time) / 86400) * 86400;
    return day - ((day - 345600) % 604800);
}

function numbered(values, scope){
    const source = values[scope] || {};
    const result = {};
    for(const [bucket, value] of Object.entries(source)) result[bucket] = Number(value);
    return result;
}

function fixedBuckets(values, scope, buckets){
    const source = numbered(values, scope);
    return Object.fromEntries(buckets.map(bucket => [bucket, Number(source[bucket] || 0)]));
}

function invalidParts(rows, invalidTotal){
    const reasons = rows
        .map(row => ({ status: String(row.bucket), count: Number(row.value) }))
        .sort((a, b) => b.count - a.count || (a.status < b.status ? -1 : a.status > b.status ? 1 : 0))
    const shown = reasons.reduce((sum, row) => sum + Number(row.count), 0);
    return { reasons, other: Number(invalidTotal) - shown };
}

function rangeRows(values, scope, from){
    return Object.entries(numbered(values, scope))
        .map(([t, count]) => ({ t: Number(t), count: Number(count) }))
        .filter(row => Number(row.t) >= Number(from))
        .sort((a, b) => Number(a.t) - Number(b.t));
}

function emptyBody(config, now, times, weeksFrom, daysFrom, readiness){
    const first = times.first_time == null ? null : Number(times.first_time);
    const last = times.last_time == null ? null : Number(times.last_time);
    return { coin: String(config.coin), now,
        orders: { total: null, first_time: first, last_time: last, by_state: null,
            invalid_reasons: null, invalid_other: null, weeks_from: weeksFrom,
            weekly: null, days_from: daysFrom, daily: null },
        matches: null, counting: readiness.counting };
}

function readyBody(config, now, times, windows, values, invalidRows){
    const states = fixedBuckets(values, 'order_state', STATES);
    const invalid = invalidParts(invalidRows, states.invalid);
    const matches = fixedBuckets(values, 'match_bucket', MATCHES);
    const total = Number(values.total && values.total.orders || 0);
    const matchTotal = Number(values.total && values.total.order_matches || 0);
    return { coin: String(config.coin), now,
        orders: { total, first_time: times.first_time == null ? null : Number(times.first_time),
            last_time: times.last_time == null ? null : Number(times.last_time), by_state: states,
            invalid_reasons: invalid.reasons, invalid_other: invalid.other,
            weeks_from: windows.weeksFrom,
            weekly: rangeRows(values, 'order_week', windows.weeksFrom),
            days_from: windows.daysFrom, daily: rangeRows(values, 'order_day', windows.daysFrom) },
        matches: Object.assign({ total: matchTotal }, matches), counting: [] };
}

function counterRequest(weeksFrom, daysFrom){
    return { scopes: ['order_state', 'match_bucket'],
        pairs: [{ scope: 'total', bucket: 'orders' },
            { scope: 'total', bucket: 'order_matches' }],
        ranges: [{ scope: 'order_week', from: String(weeksFrom) },
            { scope: 'order_day', from: String(daysFrom) }] };
}

function mergedCounterSql(calls){
    const counts = String(calls[0].sql).replace('SELECT scope, bucket, value, last_index',
        "SELECT 'counts' AS stats_leg, scope, bucket, value, last_index");
    const top = String(calls[1].sql)
        .replace('SELECT bucket, value, last_index',
            "SELECT 'invalid' AS stats_leg, ? AS scope, bucket, value, last_index")
        .replace('bucket DESC LIMIT ?', 'bucket ASC LIMIT ?');
    return `SELECT * FROM (${counts}) stats_all UNION ALL SELECT * FROM (${top}) stats_top`;
}

async function readOrderCounts(db, config, weeksFrom, daysFrom){
    const calls = [];
    const capture = { doQuery: (queryConfig, sql, args) => new Promise(resolve => {
        calls.push({ queryConfig, sql, args, resolve });
    }) };
    const countsPromise = readStatsCounts(capture, config, counterRequest(weeksFrom, daysFrom));
    const invalidPromise = readTopCounts(capture, config,
        { scope: 'order_invalid', limit: 20, ties: 'bucket' });
    const args = calls[0].args.concat(['order_invalid'], calls[1].args);
    const rows = await db.doQuery(config, mergedCounterSql(calls), args) || [];
    calls[0].resolve(rows.filter(row => row.stats_leg === 'counts'));
    calls[1].resolve(rows.filter(row => row.stats_leg === 'invalid'));
    return Promise.all([countsPromise, invalidPromise]);
}

async function loadOrderStats(db, config){
    const now = Math.floor(Date.now() / 1000);
    const readiness = await statsReadiness(db, config, ['order']);
    const rows = await db.doQuery(config, ORDER_TIMES_SQL);
    const times = rows && rows[0] ? rows[0] : { first_time: null, last_time: null };
    const first = times.first_time == null ? null : Number(times.first_time);
    const nowWeek = monday(now), firstWeek = first == null ? nowWeek : monday(first);
    const weeksFrom = Math.max(firstWeek, nowWeek - (103 * 604800));
    const daysFrom = (Math.floor(now / 86400) * 86400) - (13 * 86400);
    if(!readiness.ready.order)
        return emptyBody(config, now, times, weeksFrom, daysFrom, readiness);
    const [counts, invalidRows] = await readOrderCounts(db, config, weeksFrom, daysFrom);
    return readyBody(config, now, times, { weeksFrom, daysFrom }, counts.values, invalidRows);
}

class OrderStatsReaders {
    // Every count is a stats_counts bucket. The only source reads are the two
    // order-time index seeks. One shared promise collapses simultaneous cold requests.
    async getOrderStats(config){
        const coin = config.coin;
        const ttl = parseInt(this.configInfo.env.EXPLORER_ORDER_STATS_CACHE_MS, 10) || 60000;
        const key = [coin, this._reorgGen[coin] || 0].join('|');
        if(!this._orderStatsCache) this._orderStatsCache = {};
        if(!this._orderStatsLoads) this._orderStatsLoads = {};
        const cached = this._orderStatsCache[coin];
        if(cached && cached.key === key && Date.now() - cached.at < ttl) return [cached.body];
        const active = this._orderStatsLoads[coin];
        if(active && active.key === key) return active.promise;
        const promise = loadOrderStats(this, config).then(body => {
            this._orderStatsCache[coin] = { key, at: Date.now(), body };
            return [body];
        });
        this._orderStatsLoads[coin] = { key, promise };
        try {
            return await promise;
        } finally {
            if(this._orderStatsLoads[coin] && this._orderStatsLoads[coin].promise === promise)
                delete this._orderStatsLoads[coin];
        }
    }
}

module.exports = OrderStatsReaders.prototype;
