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
 ********************************************************************/

'use strict';

const proxyquire = require('proxyquire');
const sinon = require('sinon');
const { expect } = require('chai');
const Utility = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { openIndexerTables, runOnSqlite } = require('../../../../helpers/indexer_ddl_sqlite.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', {
        mariadb: { createPool: () => ({}) }
    })
});
let readiness = { ready: { order: true }, counting: [] };
const statsMethods = proxyquire('../../../../../src/db/readers/action_lists/order_stats.js', {
    '../../stats_read_model.js': { statsReadiness: async () => readiness }
});

const TABLES = ['orders', 'actions', 'blocks', 'stats_counts'];
const NOW = 1796558400;
const DAY = 86400;
const WEEK = 604800;
const CONFIG = { coin: 'TDOGE', type: 'api', data: { method: 'getOrderStats' } };

function monday(time){
    const day = Math.floor(Number(time) / DAY) * DAY;
    return day - ((day - 345600) % WEEK);
}

function flat(sql){
    return String(sql).replace(/\s+/g, ' ').trim();
}

function insertCount(sqlite, scope, bucket, value){
    sqlite.prepare(`INSERT INTO stats_counts
        (scope,bucket,value,last_index,updated_block) VALUES (?,?,?,?,?)`)
        .run(scope, String(bucket), String(value), 999999, 999999);
}

function seedOrders(sqlite, count, firstTime){
    const block = sqlite.prepare('INSERT INTO blocks (block_index,block_time) VALUES (?,?)');
    const action = sqlite.prepare(`INSERT INTO actions
        (action_index,block_index,action_id) VALUES (?,?,1)`);
    const order = sqlite.prepare(`INSERT INTO orders
        (action_index,give_ownership,get_ownership) VALUES (?,0,0)`);
    for(let index = 1; index <= count; index++){
        const time = firstTime + (index - 1) * DAY;
        block.run(index, time);
        action.run(index, index);
        order.run(index);
    }
}

function seedStates(sqlite, values){
    for(const [bucket, value] of Object.entries(values))
        if(value) insertCount(sqlite, 'order_state', bucket, value);
}

function seedMatches(sqlite, values){
    for(const [bucket, value] of Object.entries(values))
        if(value) insertCount(sqlite, 'match_bucket', bucket, value);
}

function seedRanges(sqlite, scope, start, count, total){
    const base = Math.floor(total / count);
    let remainder = total % count;
    for(let index = 0; index < count; index++){
        const value = base + (remainder > 0 ? 1 : 0);
        insertCount(sqlite, scope, start + (index * (scope === 'order_week' ? WEEK : DAY)), value);
        remainder -= remainder > 0 ? 1 : 0;
    }
}

function seedSmall(sqlite){
    seedOrders(sqlite, 3, monday(NOW) - WEEK);
    insertCount(sqlite, 'total', 'orders', 3);
    insertCount(sqlite, 'total', 'order_matches', 1);
    seedStates(sqlite, { open: 1, complete: 1, invalid: 1 });
    insertCount(sqlite, 'order_invalid', 'invalid: insufficient funds', 1);
    seedMatches(sqlite, { instant_settled: 1 });
    seedRanges(sqlite, 'order_week', monday(NOW) - WEEK, 2, 3);
    seedRanges(sqlite, 'order_day', Math.floor(NOW / DAY) * DAY, 1, 1);
}

function expectedSmallBody(){
    const first = monday(NOW) - WEEK;
    const day = Math.floor(NOW / DAY) * DAY;
    return { coin: 'TDOGE', now: NOW,
        orders: { total: 3, first_time: first, last_time: first + (2 * DAY),
            by_state: { open: 1, cancelling: 0, expiring: 0, complete: 1,
                expired: 0, cancelled: 0, invalid: 1, unknown: 0 },
            invalid_reasons: [{ status: 'invalid: insufficient funds', count: 1 }],
            invalid_other: 0, weeks_from: first,
            weekly: [{ t: first, count: 2 }, { t: first + WEEK, count: 1 }],
            days_from: day - (13 * DAY), daily: [{ t: day, count: 1 }] },
        matches: { total: 1, instant_settled: 1, coinpay_settled: 0,
            coinpay_waiting: 0, coinpay_expired: 0, other: 0 },
        counting: [] };
}

function largeStates(){
    return { open: 2, cancelling: 3, expiring: 4, complete: 100,
        expired: 70, cancelled: 50, invalid: 30, unknown: 41 };
}

function seedLarge(sqlite){
    const firstWeek = monday(NOW) - (39 * WEEK);
    seedOrders(sqlite, 300, firstWeek);
    insertCount(sqlite, 'total', 'orders', 300);
    insertCount(sqlite, 'total', 'order_matches', 60);
    seedStates(sqlite, largeStates());
    for(let index = 1; index <= 25; index++)
        insertCount(sqlite, 'order_invalid', 'invalid: reason ' + String(index).padStart(2, '0'), 1);
    seedMatches(sqlite, { instant_settled: 10, coinpay_settled: 11,
        coinpay_waiting: 12, coinpay_expired: 13, other: 14 });
    seedRanges(sqlite, 'order_week', firstWeek, 40, 300);
    seedRanges(sqlite, 'order_day', (Math.floor(NOW / DAY) * DAY) - (19 * DAY), 20, 100);
}

function typedRows(rows){
    return rows.map(row => {
        const copy = Object.assign({}, row);
        for(const key of ['first_time', 'last_time', 'value', 'last_index'])
            if(copy[key] != null) copy[key] = String(copy[key]);
        return copy;
    });
}

function makeDb(sqlite){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo), hubOperational: null });
    Object.defineProperty(db, 'getOrderStats',
        Object.getOwnPropertyDescriptor(statsMethods, 'getOrderStats'));
    db._reorgGen = { TDOGE: 0 };
    db.captured = [];
    db.doQuery = sinon.stub().callsFake(async (config, sql, args) => {
        db.captured.push({ text: flat(sql), args: args || [] });
        return typedRows(runOnSqlite(sqlite, sql, args));
    });
    return db;
}

function fixture(ctx, seed){
    const sqlite = openIndexerTables(ctx, TABLES);
    if(!sqlite) return null;
    seed(sqlite);
    return { sqlite, db: makeDb(sqlite) };
}

function close(...fixtures){
    for(const value of fixtures) if(value && value.sqlite) value.sqlite.close();
}

function assertTwoStatementPlan(db){
    expect(db.captured).to.have.length(2);
    expect(db.captured[0].text).to.include('FROM orders m');
    expect(db.captured[0].text.match(/FROM orders m/g)).to.have.length(2);
    expect(db.captured[1].text).to.include('FROM stats_counts WHERE');
    expect(new Set(db.captured.map(call => call.text)).size).to.equal(2);
    expect(db.captured[0].args).to.deep.equal([]);
    expect(db.captured[1].args.some(arg => /^\d{1,3}$/.test(String(arg)))).to.equal(false);
}

function assertNoUnboundedSourceReads(db){
    for(const call of db.captured){
        for(const table of ['orders', 'order_statuses', 'order_matches', 'coinpay_statuses']){
            if(!new RegExp('FROM ' + table + '\\b').test(call.text)) continue;
            expect(call.text.includes(' WHERE ') || call.text.includes(' LIMIT '), call.text).to.equal(true);
        }
    }
}

function useClock(){
    beforeEach(function(){
        readiness = { ready: { order: true }, counting: [] };
        process.env.EXPLORER_ORDER_STATS_CACHE_MS = '60000';
        sinon.useFakeTimers({ now: NOW * 1000 });
    });

    afterEach(function(){
        delete process.env.EXPLORER_ORDER_STATS_CACHE_MS;
        sinon.restore();
    });
}

describe('Database#getOrderStats', function(){
    useClock();
    it('keeps the same two statements from three to 300 orders', async function(){
        const small = fixture(this, seedSmall);
        const large = fixture(this, seedLarge);
        try {
            const [smallBody] = await small.db.getOrderStats(CONFIG);
            const [largeBody] = await large.db.getOrderStats(CONFIG);
            assertTwoStatementPlan(small.db);
            assertTwoStatementPlan(large.db);
            expect(small.db.captured.map(call => call.text))
                .to.deep.equal(large.db.captured.map(call => call.text));
            expect(smallBody).to.deep.equal(expectedSmallBody());
            expect(Object.values(smallBody.orders.by_state).reduce((a, b) => a + b, 0)).to.equal(3);
            expect(Object.values(largeBody.orders.by_state).reduce((a, b) => a + b, 0)).to.equal(300);
            assertNoUnboundedSourceReads(small.db);
            assertNoUnboundedSourceReads(large.db);
        } finally { close(small, large); }
    });
});

describe('Database#getOrderStats', function(){
    useClock();
    it('folds invalid reasons, matches and bounded time buckets', async function(){
        const value = fixture(this, seedLarge);
        try {
            const [body] = await value.db.getOrderStats(CONFIG);
            expect(body.orders.invalid_reasons).to.have.length(20);
            expect(body.orders.invalid_reasons[0]).to.deep.equal({ status: 'invalid: reason 01', count: 1 });
            expect(body.orders.invalid_reasons[19]).to.deep.equal({ status: 'invalid: reason 20', count: 1 });
            expect(body.orders.invalid_other).to.equal(10);
            expect(body.matches).to.deep.equal({ total: 60, instant_settled: 10,
                coinpay_settled: 11, coinpay_waiting: 12, coinpay_expired: 13, other: 14 });
            expect(Object.values(body.matches).slice(1).reduce((a, b) => a + b, 0)).to.equal(body.matches.total);
            expect(body.orders.weekly).to.have.length(40);
            expect(body.orders.weekly.every(row => monday(row.t) === row.t)).to.equal(true);
            expect(body.orders.daily).to.have.length(14);
            expect(body.orders.daily[0].t).to.equal(body.orders.days_from);
            expect(body.counting).to.deep.equal([]);
        } finally { close(value); }
    });

    it('caps weekly history at 104 Monday buckets', async function(){
        const value = fixture(this, sqlite => {
            const first = monday(NOW) - (109 * WEEK);
            seedOrders(sqlite, 1, first);
            insertCount(sqlite, 'total', 'orders', 110);
            insertCount(sqlite, 'total', 'order_matches', 0);
            seedStates(sqlite, { open: 110 });
            seedRanges(sqlite, 'order_week', first, 110, 110);
        });
        try {
            const [body] = await value.db.getOrderStats(CONFIG);
            expect(body.orders.weeks_from).to.equal(monday(NOW) - (103 * WEEK));
            expect(body.orders.weekly).to.have.length(104);
            expect(body.orders.weekly[0].t).to.equal(body.orders.weeks_from);
        } finally { close(value); }
    });

    it('answers an empty chain with zeros, null times and the same plan', async function(){
        const value = fixture(this, sqlite => {
            insertCount(sqlite, 'total', 'orders', 0);
            insertCount(sqlite, 'total', 'order_matches', 0);
        });
        try {
            const [body] = await value.db.getOrderStats(CONFIG);
            assertTwoStatementPlan(value.db);
            expect(body.orders.total).to.equal(0);
            expect(body.orders.first_time).to.equal(null);
            expect(body.orders.last_time).to.equal(null);
            expect(body.orders.weeks_from).to.equal(monday(NOW));
            expect(body.orders.weekly).to.deep.equal([]);
            expect(body.orders.daily).to.deep.equal([]);
            expect(Object.values(body.orders.by_state)).to.deep.equal([0, 0, 0, 0, 0, 0, 0, 0]);
            expect(body.matches.total).to.equal(0);
        } finally { close(value); }
    });
});

describe('Database#getOrderStats', function(){
    useClock();
    it('serves warm calls, invalidates on reorg and shares cold loads', async function(){
        const value = fixture(this, seedSmall);
        try {
            await value.db.getOrderStats(CONFIG);
            await value.db.getOrderStats(CONFIG);
            expect(value.db.captured).to.have.length(2);
            value.db._reorgGen.TDOGE++;
            await value.db.getOrderStats(CONFIG);
            expect(value.db.captured).to.have.length(4);
            const concurrent = makeDb(value.sqlite);
            await Promise.all([concurrent.getOrderStats(CONFIG), concurrent.getOrderStats(CONFIG)]);
            expect(concurrent.captured).to.have.length(2);
        } finally { close(value); }
    });

    it('returns null counter sections without running their statement', async function(){
        readiness = { ready: { order: false }, counting: ['order'] };
        const value = fixture(this, seedSmall);
        try {
            const [body] = await value.db.getOrderStats(CONFIG);
            expect(value.db.captured).to.have.length(1);
            expect(value.db.captured[0].text).to.include('FROM orders m');
            expect(body.orders.total).to.equal(null);
            expect(body.orders.by_state).to.equal(null);
            expect(body.orders.invalid_reasons).to.equal(null);
            expect(body.orders.invalid_other).to.equal(null);
            expect(body.orders.weekly).to.equal(null);
            expect(body.orders.daily).to.equal(null);
            expect(body.matches).to.equal(null);
            expect(body.counting).to.deep.equal(['order']);
        } finally { close(value); }
    });
});
