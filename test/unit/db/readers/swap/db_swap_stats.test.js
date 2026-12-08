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
let readiness = { ready: { swap: true }, counting: [] };
const statsMethods = proxyquire('../../../../../src/db/readers/action_lists/swap_stats.js', {
    '../../stats_read_model.js': { statsReadiness: async () => readiness }
});

const BASE_TABLES = ['swaps', 'swap_edits', 'swap_matches', 'actions', 'blocks',
    'index_statuses', 'index_tickers', 'index_coins', 'index_memos'];
const TABLES = BASE_TABLES.concat(['stats_counts', 'stats_members']);
const STATES = ['open', 'cancelling', 'expiring', 'complete', 'cancelled',
    'expired', 'invalid', 'unknown'];
const NOW = 1796500000;

function config(){
    return makeConfig({ coin: 'TDOGE', type: 'api',
        data: { method: 'getSwapStats', search: null } });
}

function flat(sql){ return String(sql).replace(/\s+/g, ' ').trim(); }
function normalized(sql){ return flat(sql).replace(/IN \((?:\?,?)+\)/g, 'IN (?)'); }

function seedReferences(sqlite){
    sqlite.exec(`INSERT INTO index_statuses (id,status) VALUES (1,'valid'),(2,'invalid');
        INSERT INTO index_coins (id,coin) VALUES (1,'DOGE');
        INSERT INTO index_tickers (id,tick,block_index) VALUES
            (1,'MGRTEST',1),(2,'DOGESWAP',1);
        INSERT INTO index_memos (id,memo) VALUES (1,'QA rematch 46 B');`);
}

function insertAction(sqlite, action, block, time){
    sqlite.prepare('INSERT INTO blocks (block_index,block_time) VALUES (?,?)').run(block, time);
    sqlite.prepare(`INSERT INTO actions (action_index,block_index,action_id)
        VALUES (?,?,1)`).run(action, block);
}

function insertSwap(sqlite, index, state){
    insertAction(sqlite, index, index, NOW - index);
    const status = state === 'invalid' ? 2 : 1;
    sqlite.prepare(`INSERT INTO swaps (action_index,give_coin_id,give_tick_id,
        give_amount,get_coin_id,get_tick_id,get_amount,give_ownership,get_ownership,
        expiration,memo_id,status_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(index, 1, 1, '1', 1, 2, '1', index === 1 ? 1 : 0, 0,
            NOW + 1000 + index, index === 1 ? 1 : null, status);
    sqlite.prepare(`INSERT INTO stats_members (scope,entity_id,state,buckets,updated_block)
        VALUES ('swap',?,?,?,1)`).run(index, state, 'swap_state:' + state);
}

function pairBucket(index){
    if(index === 0) return 'DOGE\tDOGESWAP\tDOGE\tMGRTEST';
    return 'DOGE\tPAIR' + String(index).padStart(2, '0') + '\tDOGE\tSIDE' +
        String(index).padStart(2, '0');
}

function insertCount(sqlite, scope, bucket, value, lastIndex){
    sqlite.prepare(`INSERT INTO stats_counts
        (scope,bucket,value,last_index,updated_block) VALUES (?,?,?,?,1)`)
        .run(scope, bucket, value, lastIndex || 0);
}

function seedCounts(sqlite, states, pairCount, matchCount){
    for(const state of STATES)
        insertCount(sqlite, 'swap_state', state,
            states.filter(value => value === state).length, states.length);
    insertCount(sqlite, 'total', 'swaps', states.length, states.length);
    insertCount(sqlite, 'total', 'swap_matches', matchCount, matchCount);
    for(let index = 0; index < pairCount; index++){
        const lastIndex = Math.max(1, states.length - index);
        insertCount(sqlite, 'swap_pair', pairBucket(index), pairCount - index, lastIndex);
    }
}

function seedMatches(sqlite, count){
    for(let index = 1; index <= count; index++){
        const action = 100000 + index;
        insertAction(sqlite, action, action, NOW - count + index);
        const valid = index !== count || count === 1;
        sqlite.prepare(`INSERT INTO swap_matches (action_index,give_action_index,
            give_coin_id,give_tick_id,give_amount,get_action_index,get_coin_id,
            get_tick_id,get_amount,status_id) VALUES (?,?,?,?,?,?,?,?,?,?)`)
            .run(action, 1, 1, 1, '1', 2, 1, 2, '1', valid ? 1 : 2);
    }
}

function seedEdits(sqlite, count, liveIds){
    for(let index = 1; index <= count; index++){
        const swap = liveIds[(index - 1) % liveIds.length];
        sqlite.prepare(`INSERT INTO swap_edits
            (action_index,swap_action_index,expiration,status_id) VALUES (?,?,?,1)`)
            .run(200000 + index, swap, NOW + 5000 + index);
    }
}

function seedFixture(sqlite, options){
    seedReferences(sqlite);
    const states = [];
    for(let index = 1; index <= options.swaps; index++){
        const state = options.noLive ? (index % 2 ? 'complete' : 'cancelled') :
            STATES[(index - 1) % STATES.length];
        states.push(state);
        insertSwap(sqlite, index, state);
    }
    seedMatches(sqlite, options.matches);
    const live = states.map((state, index) => ({ state, id: index + 1 }))
        .filter(row => ['open', 'cancelling', 'expiring'].includes(row.state))
        .map(row => row.id);
    if(options.edits && live.length) seedEdits(sqlite, options.edits, live);
    seedCounts(sqlite, states, options.pairs, options.matches);
}

function makeDb(sqlite){
    const configInfo = createConfigInfoStub();
    configInfo.env.EXPLORER_SWAP_STATS_CACHE_MS = '60000';
    const db = new Database({ configInfo, util: new Utility(configInfo), hubOperational: null });
    Object.defineProperty(db, 'getSwapStats',
        Object.getOwnPropertyDescriptor(statsMethods, 'getSwapStats'));
    db._reorgGen = { TDOGE: 0 };
    const queries = [];
    db.doQuery = sinon.stub().callsFake(async (request, sql, args) => {
        queries.push({ text: flat(sql), normalized: normalized(sql), args: args || [] });
        return runOnSqlite(sqlite, sql, args);
    });
    db.capturedQueries = queries;
    return db;
}

function fixture(ctx, options){
    const sqlite = openIndexerTables(ctx, TABLES);
    if(!sqlite) return null;
    seedFixture(sqlite, options);
    return { sqlite, db: makeDb(sqlite) };
}

function closeFixture(value){ if(value && value.sqlite) value.sqlite.close(); }

describe('Database#getSwapStats statement plan and cache', function(){
    beforeEach(function(){
        readiness = { ready: { swap: true }, counting: [] };
        sinon.useFakeTimers({ now: NOW * 1000 });
    });
    afterEach(function(){ sinon.restore(); });

    it('is composed onto Database.prototype', function(){
        expect(Database.prototype.getSwapStats).to.be.a('function');
    });

    it('keeps the six-statement plan constant from 3 to 300 swaps', async function(){
        const small = fixture(this, { swaps: 3, pairs: 3, matches: 3, edits: 2 });
        const large = fixture(this, { swaps: 300, pairs: 40, matches: 120, edits: 60 });
        try {
            await small.db.getSwapStats(config());
            await large.db.getSwapStats(config());
            expect(small.db.capturedQueries).to.have.length(6);
            expect(large.db.capturedQueries).to.have.length(6);
            expect(small.db.capturedQueries.map(call => call.normalized))
                .to.deep.equal(large.db.capturedQueries.map(call => call.normalized));
            expect(new Set(small.db.capturedQueries.map(call => call.text)).size).to.equal(6);
            expect(small.db.capturedQueries.map(call => call.text)).to.satisfy(texts =>
                texts[0].includes('FROM stats_counts WHERE') &&
                texts[1].includes('FROM stats_counts WHERE scope=?') &&
                texts[2].includes('FROM stats_members') &&
                texts[3].includes('FROM swaps m') &&
                texts[4].includes('FROM swap_matches m') &&
                texts[5].includes('FROM actions a INNER JOIN blocks b'));
            for(const call of small.db.capturedQueries)
                expect(call.text).to.not.match(/(?:swap_)?action_index\s*=\s*\?/);
            for(const call of small.db.capturedQueries.filter(query =>
                query.text.includes('action_index IN')))
                expect(call.args.length).to.be.greaterThan(1);
        } finally { closeFixture(small); closeFixture(large); }
    });

    it('skips the expiry statement when no swap is live', async function(){
        const value = fixture(this,
            { swaps: 3, pairs: 3, matches: 3, edits: 0, noLive: true });
        try {
            await value.db.getSwapStats(config());
            expect(value.db.capturedQueries).to.have.length(5);
            expect(value.db.capturedQueries.some(call => call.text.includes('FROM swap_edits e')))
                .to.equal(false);
        } finally { closeFixture(value); }
    });
});

describe('Database#getSwapStats empty response and cache', function(){
    beforeEach(function(){
        readiness = { ready: { swap: true }, counting: [] };
        sinon.useFakeTimers({ now: NOW * 1000 });
    });
    afterEach(function(){ sinon.restore(); });

    it('returns the complete empty shape without unbounded reads', async function(){
        const value = fixture(this, { swaps: 0, pairs: 0, matches: 0, edits: 0 });
        try {
            const [body] = await value.db.getSwapStats(config());
            expect(value.db.capturedQueries).to.have.length(4);
            expect(body.swaps).to.deep.equal({ total: 0, live: 0,
                by_state: { open: 0, cancelling: 0, expiring: 0, complete: 0,
                    cancelled: 0, expired: 0, invalid: 0, unknown: 0 } });
            expect(body.next_expiry).to.equal(null);
            expect(body.matches).to.deep.equal({ total: 0, latest: null });
            expect(body.top_pairs).to.deep.equal([]);
        } finally { closeFixture(value); }
    });

    it('caches, invalidates on reorg, and shares one cold promise', async function(){
        const value = fixture(this, { swaps: 3, pairs: 3, matches: 3, edits: 2 });
        try {
            await Promise.all([value.db.getSwapStats(config()), value.db.getSwapStats(config())]);
            expect(value.db.capturedQueries).to.have.length(6);
            await value.db.getSwapStats(config());
            expect(value.db.capturedQueries).to.have.length(6);
            value.db._reorgGen.TDOGE++;
            await value.db.getSwapStats(config());
            expect(value.db.capturedQueries).to.have.length(12);
        } finally { closeFixture(value); }
    });

    it('keeps an older generation load from replacing the current cache', async function(){
        const db = makeDb(null);
        let reachedLastQuery;
        let releaseOldLoad;
        let matches = 3;
        let firstLatest = true;
        const atLastQuery = new Promise(resolve => { reachedLastQuery = resolve; });
        const oldLoadGate = new Promise(resolve => { releaseOldLoad = resolve; });
        try {
            db.doQuery.callsFake(async (request, sql, args) => {
                const text = flat(sql);
                db.capturedQueries.push({ text, normalized: normalized(sql), args: args || [] });
                if(text.startsWith('SELECT scope, bucket')) return [
                    { scope: 'total', bucket: 'swaps', value: 0, last_index: 0 },
                    { scope: 'total', bucket: 'swap_matches', value: matches, last_index: 0 }
                ];
                if(text.includes('FROM stats_counts WHERE scope=?')) return [];
                if(text.includes('FROM stats_members')) return [];
                if(firstLatest){
                    firstLatest = false;
                    reachedLastQuery();
                    await oldLoadGate;
                }
                return [];
            });
            const oldLoad = db.getSwapStats(config());
            await atLastQuery;
            matches = 9;
            db._reorgGen.TDOGE++;
            const [current] = await db.getSwapStats(config());
            expect(current.matches.total).to.equal(9);
            releaseOldLoad();
            const [old] = await oldLoad;
            expect(old.matches.total).to.equal(3);
            const [cached] = await db.getSwapStats(config());
            expect(cached.matches.total).to.equal(9);
            expect(db.capturedQueries).to.have.length(8);
        } finally { releaseOldLoad(); }
    });
});

describe('Database#getSwapStats response semantics', function(){
    beforeEach(function(){
        readiness = { ready: { swap: true }, counting: [] };
        sinon.useFakeTimers({ now: NOW * 1000 });
    });
    afterEach(function(){ sinon.restore(); });

    it('folds every state and returns live as the three live buckets', async function(){
        const value = fixture(this, { swaps: 8, pairs: 8, matches: 5, edits: 0 });
        try {
            const [body] = await value.db.getSwapStats(config());
            expect(body.coin).to.equal('TDOGE');
            expect(body.now).to.equal(NOW);
            expect(body.swaps.total).to.equal(8);
            expect(body.swaps.live).to.equal(3);
            expect(body.swaps.by_state).to.deep.equal({ open: 1, cancelling: 1,
                expiring: 1, complete: 1, cancelled: 1, expired: 1,
                invalid: 1, unknown: 1 });
            expect(body.swaps.total).to.equal(Object.values(body.swaps.by_state)
                .reduce((sum, count) => sum + count, 0));
            expect([body.now, body.swaps.total, body.swaps.live, body.matches.total]
                .every(Number.isInteger)).to.equal(true);
            expect(body.counting).to.deep.equal([]);
        } finally { closeFixture(value); }
    });

    it('uses the latest valid edit and skips expirations before now', async function(){
        const value = fixture(this, { swaps: 8, pairs: 8, matches: 5, edits: 0 });
        try {
            value.sqlite.prepare('UPDATE swaps SET expiration=? WHERE action_index=1')
                .run(NOW + 1000);
            value.sqlite.prepare('UPDATE swaps SET expiration=? WHERE action_index=2')
                .run(NOW + 2000);
            value.sqlite.prepare('UPDATE swaps SET expiration=? WHERE action_index=3')
                .run(NOW - 1);
            const add = value.sqlite.prepare(`INSERT INTO swap_edits
                (action_index,swap_action_index,expiration,status_id) VALUES (?,?,?,?)`);
            add.run(9001, 1, NOW + 3000, 1);
            add.run(9002, 1, NOW + 100, 2);
            const [body] = await value.db.getSwapStats(config());
            expect(body.next_expiry).to.deep.equal({ action_index: '2',
                expiration: NOW + 2000 });
        } finally { closeFixture(value); }
    });
});

describe('Database#getSwapStats matches and pairs', function(){
    beforeEach(function(){
        readiness = { ready: { swap: true }, counting: [] };
        sinon.useFakeTimers({ now: NOW * 1000 });
    });
    afterEach(function(){ sinon.restore(); });

    it('returns the newest valid match with its give offer metadata', async function(){
        const value = fixture(this, { swaps: 8, pairs: 8, matches: 5, edits: 0 });
        try {
            const [body] = await value.db.getSwapStats(config());
            expect(body.matches.total).to.equal(5);
            expect(body.matches.latest).to.deep.include({ action_index: '100004',
                give_action_index: '1', get_action_index: '2', give_coin: 'DOGE',
                give_tick: 'MGRTEST', give_amount: '1', get_coin: 'DOGE',
                get_tick: 'DOGESWAP', get_amount: '1', give_ownership: true,
                get_ownership: false, memo: 'QA rematch 46 B' });
            expect(body.matches.latest.block_index).to.be.a('number');
            expect(body.matches.latest.block_time).to.be.a('number');
        } finally { closeFixture(value); }
    });

    it('defaults ownership and memo when the give offer is absent', async function(){
        const value = fixture(this, { swaps: 8, pairs: 8, matches: 5, edits: 0 });
        try {
            value.sqlite.prepare(`UPDATE swap_matches SET give_action_index=999999
                WHERE action_index=100004`).run();
            const [body] = await value.db.getSwapStats(config());
            expect(body.matches.latest).to.deep.include({ action_index: '100004',
                give_action_index: '999999', give_ownership: false,
                get_ownership: false, memo: null });
        } finally { closeFixture(value); }
    });

    it('splits, caps, ranks, and tie-orders pair buckets', async function(){
        const value = fixture(this, { swaps: 8, pairs: 8, matches: 5, edits: 0 });
        try {
            value.sqlite.exec(`UPDATE stats_counts SET value=10
                WHERE scope='swap_pair' AND bucket IN
                ('DOGE\tDOGESWAP\tDOGE\tMGRTEST','DOGE\tPAIR01\tDOGE\tSIDE01');`);
            const [body] = await value.db.getSwapStats(config());
            expect(body.top_pairs).to.have.length(5);
            expect(body.top_pairs.map(row => row.rank)).to.deep.equal([1, 2, 3, 4, 5]);
            expect(body.top_pairs[0]).to.deep.include({ a_coin: 'DOGE',
                a_tick: 'DOGESWAP', b_coin: 'DOGE', b_tick: 'MGRTEST', swaps: 10 });
            expect(body.top_pairs[1]).to.deep.include({ a_coin: 'DOGE',
                a_tick: 'PAIR01', b_coin: 'DOGE', b_tick: 'SIDE01', swaps: 10 });
            expect(body.top_pairs[0].last_time).to.be.a('number');
            expect(body.top_pairs.every(row => Number.isInteger(row.rank) &&
                Number.isInteger(row.swaps) && Number.isInteger(row.last_time))).to.equal(true);
        } finally { closeFixture(value); }
    });
});

describe('Database#getSwapStats readiness and bounded reads', function(){
    beforeEach(function(){
        readiness = { ready: { swap: true }, counting: [] };
        sinon.useFakeTimers({ now: NOW * 1000 });
    });
    afterEach(function(){ sinon.restore(); });

    it('nulls swap-backed sections while still reading the latest match', async function(){
        readiness = { ready: { swap: false }, counting: ['swap'] };
        const value = fixture(this, { swaps: 3, pairs: 3, matches: 3, edits: 0 });
        try {
            const [body] = await value.db.getSwapStats(config());
            expect(value.db.capturedQueries).to.have.length(1);
            expect(value.db.capturedQueries[0].text).to.include('FROM swap_matches m');
            expect(body.swaps).to.equal(null);
            expect(body.next_expiry).to.equal(null);
            expect(body.matches.total).to.equal(null);
            expect(body.matches.latest.action_index).to.equal('100002');
            expect(body.top_pairs).to.equal(null);
            expect(body.counting).to.deep.equal(['swap']);
        } finally { closeFixture(value); }
    });

    it('keeps every source-table read bounded by an IN list or index limit', async function(){
        const value = fixture(this, { swaps: 8, pairs: 8, matches: 5, edits: 3 });
        try {
            await value.db.getSwapStats(config());
            const sourceReads = value.db.capturedQueries.filter(call =>
                /\b(?:swaps|swap_statuses|swap_edits)\b/.test(call.text));
            expect(sourceReads).to.not.be.empty;
            for(const call of sourceReads)
                expect(call.text).to.match(/\bWHERE\b.*(?:\bIN \(|\bLIMIT\b)|\bLIMIT\b/s);
        } finally { closeFixture(value); }
    });
});
