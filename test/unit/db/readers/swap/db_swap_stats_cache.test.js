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

function useReadyClock(){
    beforeEach(function(){
        readiness = { ready: { swap: true }, counting: [] };
        sinon.useFakeTimers({ now: NOW * 1000 });
    });
    afterEach(function(){ sinon.restore(); });
}

describe('Database#getSwapStats statement plan and cache', function(){
    useReadyClock();

    it('keeps order and swap statistics composed onto Database.prototype', function(){
        expect(Database.prototype.getOrderStats).to.be.a('function');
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

    it('awaits a refreshed body after the cache TTL expires', async function(){
        const value = fixture(this, { swaps: 3, pairs: 3, matches: 3, edits: 2 });
        try {
            const [initial] = await value.db.getSwapStats(config());
            expect(initial.matches.total).to.equal(3);
            value.sqlite.prepare(`UPDATE stats_counts SET value=9
                WHERE scope='total' AND bucket='swap_matches'`).run();
            sinon.clock.tick(60001);
            const [refreshed] = await value.db.getSwapStats(config());
            expect(refreshed.matches.total).to.equal(9);
            expect(refreshed.now).to.equal(NOW + 60);
            expect(value.db.capturedQueries).to.have.length(12);
        } finally { closeFixture(value); }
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
    useReadyClock();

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
        const db = makeDb(null); let matches = 3, firstLatest = true;
        const atLastQuery = Promise.withResolvers(), oldLoadGate = Promise.withResolvers();
        try {
            db.doQuery.callsFake(async (request, sql, args) => {
                const text = flat(sql); db.capturedQueries.push({ text,
                    normalized: normalized(sql), args: args || [] });
                if(text.startsWith('SELECT scope, bucket')) return [
                    { scope: 'total', bucket: 'swaps', value: 0, last_index: 0 },
                    { scope: 'total', bucket: 'swap_matches', value: matches, last_index: 0 }];
                if(text.includes('FROM stats_counts WHERE scope=?') ||
                    text.includes('FROM stats_members')) return [];
                if(firstLatest){
                    firstLatest = false;
                    atLastQuery.resolve();
                    await oldLoadGate.promise;
                }
                return [];
            });
            const oldLoad = db.getSwapStats(config()), sharedOldLoad = db.getSwapStats(config());
            await atLastQuery.promise;
            matches = 9; db._reorgGen.TDOGE++;
            const [current] = await db.getSwapStats(config());
            expect(current.matches.total).to.equal(9); oldLoadGate.resolve();
            const [[old], [sharedOld]] = await Promise.all([oldLoad, sharedOldLoad]);
            expect([old.matches.total, sharedOld.matches.total]).to.deep.equal([3, 3]);
            const [cached] = await db.getSwapStats(config());
            expect(cached.matches.total).to.equal(9); expect(db.capturedQueries).to.have.length(8);
        } finally { oldLoadGate.resolve(); }
    });
});
