/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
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
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');
const { openIndexerTables, runOnSqlite } = require('../../../../helpers/indexer_ddl_sqlite.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', {
        mariadb: { createPool: () => ({}) }
    })
});

let readiness = { ready: { dispenser: true, dispense_week: true }, counting: [] };
const statsMethods = proxyquire('../../../../../src/db/readers/action_lists/dispenser_stats.js', {
    '../../stats_read_model.js': { statsReadiness: async () => readiness }
});

const TABLES = ['dispensers', 'dispenses', 'dispenser_statuses', 'dispenser_edits',
    'actions', 'blocks', 'index_statuses', 'index_tickers', 'index_coins',
    'index_fiats', 'index_addresses', 'stats_dispenser', 'stats_counts'];
const NOW = 1764900000;
const DAY = 86400;
const WEEK = 604800;

function config(){
    return makeConfig({ coin: 'TBTC', type: 'api',
        data: { method: 'getDispenserStats', search: null } });
}

function flat(sql){
    return String(sql).replace(/\s+/g, ' ').trim();
}

function normalized(sql){
    return flat(sql).replace(/IN \((?:\?,?)+\)/g, 'IN (?)');
}

function mondayStart(now){
    return now - ((now - 345600) % WEEK);
}

function seedReferences(sqlite, count){
    sqlite.exec(`INSERT INTO index_statuses (id,status) VALUES
        (1,'valid'),(2,'invalid'),(3,'open'),(4,'cancelling'),(5,'cancelled');
        INSERT INTO index_tickers (id,tick,block_index) VALUES (1,'XCHAIN',1);
        INSERT INTO index_coins (id,coin) VALUES (1,'BTC');`);
    const address = sqlite.prepare('INSERT INTO index_addresses (id,address,block_index) VALUES (?,?,?)');
    for(let index = 1; index <= count; index++) address.run(index, 'dispenser-' + index, 1);
    address.run(10001, 'buyer-top', 1);
}

function createState(index, count, liveCount, unknownIndex){
    if(index === count) return { createStatus: 2, statusId: null, status: 'invalid' };
    if(index === unknownIndex) return { createStatus: 1, statusId: null, status: 'unknown' };
    if(index <= liveCount){
        const cancelling = index % 2 === 0;
        return { createStatus: 1, statusId: cancelling ? 4 : 3,
            status: cancelling ? 'cancelling' : 'open' };
    }
    return { createStatus: 1, statusId: 5, status: 'cancelled' };
}

function insertDispenser(sqlite, data){
    sqlite.prepare(`INSERT INTO dispensers (action_index,give_coin_id,give_tick_id,
        give_amount,give_escrow,give_ownership,get_coin_id,get_tick_id,get_amount,
        get_address_id,fiat_id,fiat_amount,expiration,status_id)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...data);
}

function seedDispenser(sqlite, index, options){
    const id = index * 10;
    const state = createState(index, options.count, options.liveCount, options.unknownIndex);
    const created = NOW - (6 * DAY) + index;
    sqlite.prepare('INSERT INTO blocks (block_index,block_time) VALUES (?,?)').run(index, created);
    sqlite.prepare(`INSERT INTO actions (action_index,block_index,action_id)
        VALUES (?,?,1)`).run(id, index);
    insertDispenser(sqlite, [id, 1, 1, '10', String(index * 100), 0, 1, null,
        '0.00' + index, index, null, null, NOW + (index + 1) * DAY, state.createStatus]);
    if(state.statusId != null) sqlite.prepare(`INSERT INTO dispenser_statuses
        (action_index,dispenser_action_index,status_id) VALUES (?,?,?)`)
        .run(id, id, state.statusId);
    seedDispenserStats(sqlite, id, index, state.status);
}

function seedDispenserStats(sqlite, id, index, status){
    const invalid = status === 'invalid';
    sqlite.prepare(`INSERT INTO stats_dispenser
        (dispenser_action_index,status,tries,valid,last_time,stock_num,lot_num,updated_block)
        VALUES (?,?,?,?,?,?,?,?)`).run(id, status, invalid ? 0 : 1000 - index,
        invalid ? 0 : 900 - index, invalid ? null : NOW - index,
        invalid ? null : String(index * 100), invalid ? null : '0.00' + index, 50000);
}

function seedDispense(sqlite, index){
    const action = 100000 + index;
    const block = 10000 + index;
    const time = NOW - (index % 2 ? 3600 : 2 * DAY) + index;
    const amount = index === 1 ? '80' : '20';
    sqlite.prepare('INSERT INTO blocks (block_index,block_time) VALUES (?,?)').run(block, time);
    sqlite.prepare(`INSERT INTO actions (action_index,block_index,action_id)
        VALUES (?,?,1)`).run(action, block);
    sqlite.prepare(`INSERT INTO dispenses (action_index,dispenser_action_index,
        give_coin_id,give_tick_id,give_amount,get_coin_id,get_amount,destination_id,status_id)
        VALUES (?,?,?,?,?,?,?,?,?)`).run(action, index * 10, 1, 1, amount, 1, '1', 10001,
        index % 4 === 0 ? 2 : 1);
}

function insertWindowDispense(sqlite, action, dispenser, block, time){
    sqlite.prepare('INSERT INTO blocks (block_index,block_time) VALUES (?,?)').run(block, time);
    sqlite.prepare('INSERT INTO actions (action_index,block_index,action_id) VALUES (?,?,1)')
        .run(action, block);
    sqlite.prepare(`INSERT INTO dispenses (action_index,dispenser_action_index,
        give_coin_id,give_tick_id,give_amount,get_coin_id,get_amount,destination_id,status_id)
        VALUES (?,?,?,?,?,?,?,?,1)`).run(action, dispenser, 1, 1, '1', 1, '1', 10001);
}

function configureTrending(sqlite){
    sqlite.exec(`DELETE FROM dispenses;
        DELETE FROM actions WHERE action_index >= 100000;
        DELETE FROM blocks WHERE block_index >= 10000 AND block_index < 50000;`);
    const allOrder = [40, 30, 20, 10, 50];
    for(let index = 0; index < allOrder.length; index++) sqlite.prepare(`UPDATE stats_dispenser
        SET valid=?, tries=?, last_time=? WHERE dispenser_action_index=?`)
        .run(500 - index * 100, 50 - index, NOW - index, allOrder[index]);
    const recent = new Map([[30, 4], [10, 3], [50, 2], [20, 1]]);
    const weekly = new Map([[20, 9], [50, 8], [10, 7], [30, 6], [40, 5]]);
    let serial = 0;
    for(const [id, total] of weekly){
        const recentCount = recent.get(id) || 0;
        for(let count = recentCount; count < total; count++){
            serial++;
            insertWindowDispense(sqlite, 200000 + serial, id, 20000 + serial,
                NOW - (2 * DAY) + serial);
        }
    }
    for(const [id, total] of recent) for(let count = 0; count < total; count++){
        serial++;
        insertWindowDispense(sqlite, 300000 + serial, id, 30000 + serial, NOW - 3600 + serial);
    }
}

function seedCounts(sqlite, options){
    const week = mondayStart(NOW);
    const rows = [
        ['total', 'dispensers', options.count],
        ['total', 'dispenses', options.count],
        ['total', 'dispenses_valid', options.count - Math.floor(options.count / 4)],
        ['dispense_week_tries', String(week - WEEK), 2],
        ['dispense_week_valid', String(week - WEEK), 1],
        ['dispense_week_tries', String(week), options.count],
        ['dispense_week_valid', String(week), options.count - Math.floor(options.count / 4)],
        ['dispense_buyer', '10001', options.count]
    ];
    for(const status of ['open', 'cancelling', 'cancelled', 'invalid', 'unknown']){
        const value = status === 'open' ? Math.ceil(options.liveCount / 2) :
            status === 'cancelling' ? Math.floor(options.liveCount / 2) :
            status === 'invalid' ? (options.count ? 1 : 0) : 0;
        rows.push(['dispenser_status', status, value]);
    }
    const insert = sqlite.prepare(`INSERT INTO stats_counts
        (scope,bucket,value,last_index,updated_block) VALUES (?,?,?,?,?)`);
    for(const row of rows) insert.run(row[0], row[1], row[2], 100000, 50000);
}

function seedFixture(sqlite, options){
    seedReferences(sqlite, options.count);
    for(let index = 1; index <= options.count; index++){
        seedDispenser(sqlite, index, options);
        seedDispense(sqlite, index);
    }
    if(options.liveCount > 0) sqlite.prepare(`INSERT INTO dispenser_edits
        (action_index,dispenser_action_index,give_escrow,expiration,status_id)
        VALUES (?,?,?,?,?)`).run(90000, 10, null, NOW + (9 * DAY), 1);
    if(options.count)
        sqlite.prepare('INSERT INTO blocks (block_index,block_time) VALUES (?,?)').run(50000, NOW);
    seedCounts(sqlite, options);
}

function makeDb(sqlite){
    const configInfo = createConfigInfoStub();
    configInfo.env.EXPLORER_DISPENSER_STATS_CACHE_MS = '60000';
    const db = new Database({ configInfo, util: new Utility(configInfo), hubOperational: null });
    Object.defineProperty(db, 'getDispenserStats',
        Object.getOwnPropertyDescriptor(statsMethods, 'getDispenserStats'));
    db._reorgGen = { TBTC: 0 };
    sinon.stub(db, 'parseCoinCode').resolves({ coin: 'BTC', network: 'mainnet' });
    const queries = [];
    db.doQuery = sinon.stub().callsFake(async (request, sql, args) => {
        queries.push({ text: flat(sql), normalized: normalized(sql), args: args || [] });
        return runOnSqlite(sqlite, sql, args);
    });
    db.capturedQueries = queries;
    return db;
}

function fixture(ctx, count, liveCount, unknownIndex){
    const sqlite = openIndexerTables(ctx, TABLES);
    if(!sqlite) return null;
    seedFixture(sqlite, { count, liveCount, unknownIndex });
    return { sqlite, db: makeDb(sqlite) };
}

function closeFixture(value){
    if(value && value.sqlite) value.sqlite.close();
}

describe('Database#getDispenserStats statement plan and cache', function(){
    beforeEach(function(){
        readiness = { ready: { dispenser: true, dispense_week: true }, counting: [] };
        sinon.useFakeTimers({ now: NOW * 1000 });
    });
    afterEach(function(){ sinon.restore(); });

    it('keeps the ten-statement live plan constant from 3 to 300 dispensers', async function(){
        const small = fixture(this, 3, 2);
        const large = fixture(this, 300, 200);
        try {
            await small.db.getDispenserStats(config());
            await large.db.getDispenserStats(config());
            expect(small.db.capturedQueries).to.have.length(10);
            expect(large.db.capturedQueries).to.have.length(10);
            expect(small.db.capturedQueries.map(call => call.normalized))
                .to.deep.equal(large.db.capturedQueries.map(call => call.normalized));
            for(const call of small.db.capturedQueries)
                expect(call.text).to.not.match(/dispenser_action_index\s*=\s*\?/);
        } finally {
            closeFixture(small);
            closeFixture(large);
        }
    });

    it('uses seven post-readiness statements when no dispenser is live', async function(){
        const value = fixture(this, 3, 0);
        try {
            await value.db.getDispenserStats(config());
            expect(value.db.capturedQueries).to.have.length(7);
            const edits = value.db.capturedQueries.filter(call =>
                call.text.includes('FROM dispenser_edits m'));
            expect(edits).to.have.length(1);
            expect(edits[0].args).to.deep.equal([null]);
        } finally { closeFixture(value); }
    });

    it('stops an empty chain after anchor and counters', async function(){
        const value = fixture(this, 0, 0);
        try {
            const [body] = await value.db.getDispenserStats(config());
            expect(value.db.capturedQueries).to.have.length(2);
            expect(body.dispensers.total).to.equal(0);
            expect(body.counting).to.deep.equal([]);
        } finally { closeFixture(value); }
    });

    it('caches, invalidates on reorg, and shares one cold promise', async function(){
        const value = fixture(this, 3, 2);
        try {
            await Promise.all([value.db.getDispenserStats(config()), value.db.getDispenserStats(config())]);
            expect(value.db.capturedQueries).to.have.length(10);
            await value.db.getDispenserStats(config());
            expect(value.db.capturedQueries).to.have.length(10);
            value.db._reorgGen.TBTC++;
            await value.db.getDispenserStats(config());
            expect(value.db.capturedQueries).to.have.length(20);
        } finally { closeFixture(value); }
    });
});

describe('Database#getDispenserStats response semantics', function(){
    beforeEach(function(){
        readiness = { ready: { dispenser: true, dispense_week: true }, counting: [] };
        sinon.useFakeTimers({ now: NOW * 1000 });
    });
    afterEach(function(){ sinon.restore(); });

    it('maps statuses, expiration, escrow, records, windows and weekly buckets', async function(){
        const value = fixture(this, 4, 2, 3);
        try {
            value.sqlite.prepare('UPDATE dispenses SET status_id=1 WHERE dispenser_action_index=40').run();
            const [body] = await value.db.getDispenserStats(config());
            const rows = body.leaderboard.new.all;
            const byId = new Map(rows.map(row => [row.action_index, row]));
            expect(byId.get('10').status).to.equal('open');
            expect(byId.get('20').status).to.equal('cancelling');
            expect(byId.get('30').status).to.equal('unknown');
            expect(body.leaderboard.trending['7d'].find(row => row.action_index === '40').status)
                .to.equal('invalid');
            expect(body.dispensers.by_status.invalid).to.equal(1);
            expect(byId.get('10').expiration).to.equal(NOW + 9 * DAY);
            expect(byId.get('10').escrow_remaining).to.equal('20');
            expect(body.leaderboard.nearly_sold_out.map(row => row.action_index))
                .to.deep.equal(['10']);
            expect(body.records.biggest_stock.action_index).to.equal('30');
            expect(body.records.cheapest_lot.action_index).to.equal('10');
            expect(body.records.most_attempted.action_index).to.equal('10');
            expect(body.records.top_buyer).to.deep.equal({ address: 'buyer-top', valid_dispenses: 4 });
            expect(body.dispenses.weekly.every(row => row.t % WEEK === 345600)).to.equal(true);
            expect(body.counting).to.deep.equal([]);
        } finally { closeFixture(value); }
    });

    it('orders all three trending windows and reports the effective last time', async function(){
        const value = fixture(this, 6, 2);
        try {
            configureTrending(value.sqlite);
            const [body] = await value.db.getDispenserStats(config());
            expect(body.leaderboard.trending['24h'].map(row => row.action_index))
                .to.deep.equal(['30', '10', '50', '20']);
            expect(body.leaderboard.trending['7d'].map(row => row.action_index))
                .to.deep.equal(['20', '50', '10', '30', '40']);
            expect(body.leaderboard.trending.all.map(row => row.action_index))
                .to.deep.equal(['40', '30', '20', '10', '50']);
            expect(body.dispenses.last_time).to.be.a('number');
            expect(body.runway.next_30d).to.equal(1);
        } finally { closeFixture(value); }
    });

    it('keeps the better all-time tie breaker at the five-row boundary', async function(){
        const value = fixture(this, 7, 2);
        try {
            const update = value.sqlite.prepare(`UPDATE stats_dispenser SET valid=?, tries=?,
                last_time=? WHERE dispenser_action_index=?`);
            for(let id = 10; id <= 40; id += 10) update.run(110 - id, 100, NOW, id);
            update.run(50, 10, NOW - 10, 50);
            update.run(50, 1, NOW, 60);
            const [body] = await value.db.getDispenserStats(config());
            expect(body.leaderboard.trending.all.map(row => row.action_index))
                .to.deep.equal(['10', '20', '30', '40', '50']);
        } finally { closeFixture(value); }
    });
});

describe('Database#getDispenserStats response semantics', function(){
    beforeEach(function(){
        readiness = { ready: { dispenser: true, dispense_week: true }, counting: [] };
        sinon.useFakeTimers({ now: NOW * 1000 });
    });
    afterEach(function(){ sinon.restore(); });

    it('nulls dispenser-backed fields and skips persisted dispenser statements', async function(){
        readiness = { ready: { dispenser: false, dispense_week: true }, counting: ['dispenser'] };
        const value = fixture(this, 4, 2);
        try {
            const [body] = await value.db.getDispenserStats(config());
            expect(body.dispensers.total).to.equal(null);
            expect(body.dispensers.by_status).to.equal(null);
            expect(body.leaderboard.trending.all).to.equal(null);
            expect(body.records.biggest_stock).to.equal(null);
            expect(body.records.cheapest_lot).to.equal(null);
            expect(body.records.most_attempted).to.equal(null);
            expect(body.counting).to.deep.equal(['dispenser']);
            expect(value.db.capturedQueries.some(call => call.text.includes('FROM stats_dispenser s')))
                .to.equal(false);
            expect(value.db.capturedQueries.some(call => call.text.includes('FROM dispenser_edits m')))
                .to.equal(false);
        } finally { closeFixture(value); }
    });

    it('nulls dispense counters and buyer and skips their counter statements', async function(){
        readiness = { ready: { dispenser: true, dispense_week: false }, counting: ['dispense_week'] };
        const value = fixture(this, 4, 2);
        try {
            const [body] = await value.db.getDispenserStats(config());
            expect(body.dispenses.total).to.equal(null);
            expect(body.dispenses.valid).to.equal(null);
            expect(body.dispenses.failed).to.equal(null);
            expect(body.dispenses.weekly).to.equal(null);
            expect(body.records.top_buyer).to.equal(null);
            expect(body.counting).to.deep.equal(['dispense_week']);
            expect(value.db.capturedQueries.some(call => call.text.includes("scope='dispense_buyer'")))
                .to.equal(false);
        } finally { closeFixture(value); }
    });

    it('never restores an unbounded dispensers or dispenses source read', async function(){
        const value = fixture(this, 300, 200);
        try {
            await value.db.getDispenserStats(config());
            for(const call of value.db.capturedQueries){
                const source = /\bFROM (dispensers|dispenses)\b/.test(call.text);
                if(!source) continue;
                const bounded = /\bWHERE\b[^;]*(action_index\s*(?:>=|IN)|dispenser_action_index\s+IN)/
                    .test(call.text);
                expect(bounded || /\bLIMIT\b/.test(call.text), call.text).to.equal(true);
            }
        } finally { closeFixture(value); }
    });
});
