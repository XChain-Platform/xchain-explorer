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
 **********************************************************************/

'use strict';

const proxyquire = require('proxyquire');
const sinon = require('sinon');
const { expect } = require('chai');

const Utility = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

let readiness = { ready: { reward: true }, counting: [] };
const rewardStatsMethods = proxyquire(
    '../../../../../src/db/readers/staking_governance/reward_stats.js', {
        '../../stats_read_model.js': { statsReadiness: async () => readiness }
    });

const NOW_MS = Date.parse('2026-12-05T12:00:00Z');
const TODAY_DAY = Math.floor(NOW_MS / 1000 / 86400);

function flat(sql){
    return String(sql).replace(/\s+/g, ' ').trim();
}

function config(){
    return makeConfig({ coin: 'TBTC', data: { method: 'getRewardStats' } });
}

function counter(scope, bucket, value){
    return { scope, bucket, value: String(value), last_index: '500000' };
}

function sampleCounters(){
    const types = [
        ['anchor_bundle', 162, '1620'],
        ['rollcall_publish', 14, '140'],
        ['anchor_archive', 11, '110'],
        ['anchor_LTC', 1, '10'],
        ['anchor_DOGE', 1, '10'],
        ['anchor_BTC', 1, '10']
    ];
    const rows = [counter('total', 'rewards', 190)];
    for(const [type, rewards, amount] of types){
        rows.push(counter('reward_type_count', type, rewards));
        rows.push(counter('reward_type_amount', type, amount));
    }
    rows.push(counter('reward_day', (TODAY_DAY - 100) + ':anchor_bundle', 2));
    rows.push(counter('reward_day', (TODAY_DAY - 1) + ':anchor_bundle', 3));
    rows.push(counter('reward_day', TODAY_DAY + ':anchor_bundle', 99));
    rows.push(counter('reward_day', null, 88));
    return rows;
}

function dayCounters(size){
    return Array.from({ length: size }, (unused, index) => {
        const day = TODAY_DAY - 100 + (index % 100);
        return counter('reward_day', day + ':type_' + Math.floor(index / 100), 1);
    });
}

function makeDb(options = {}){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo), hubOperational: null });
    Object.defineProperty(db, 'getRewardStats',
        Object.getOwnPropertyDescriptor(rewardStatsMethods, 'getRewardStats'));
    db.doQuery = sinon.stub().callsFake(async (cfg, query) => {
        const sql = flat(query);
        if(sql.includes('FROM blocks b')) return options.anchor || [{ block_index: 490000 }];
        if(sql.includes('FROM stats_counts')) return options.counters || [];
        if(sql.includes('FROM validator_rewards m'))
            return options.windows || [{ rewards_7d: '20', rewards_24h: '4' }];
        throw new Error('unexpected statement: ' + sql);
    });
    return db;
}

function calls(db){
    return db.doQuery.getCalls().map(call => ({
        text: flat(call.args[1]),
        args: call.args[2] || []
    }));
}

describe('getRewardStats reader composition', function(){
    it('reaches Database.prototype', function(){
        expect(Database.prototype.getRewardStats).to.be.a('function');
    });
});

describe('getRewardStats statement plan', function(){
    let clock;

    beforeEach(function(){
        readiness = { ready: { reward: true }, counting: [] };
        clock = sinon.useFakeTimers({ now: NOW_MS });
    });

    afterEach(function(){ clock.restore(); });

    for(const size of [3, 600]){
        it('uses three statements for ' + size + ' day buckets', async function(){
            const db = makeDb({ counters: dayCounters(size) });
            const [body] = await db.getRewardStats(config());
            const captured = calls(db);
            expect(captured).to.have.length(3);
            expect(captured[0].text).to.include('FROM blocks b');
            expect(captured[1].text).to.include('FROM stats_counts');
            expect(captured[2].text).to.include('FROM validator_rewards m');
            expect(body.daily).to.have.length(100);
        });
    }

    it('uses one indexed and block-bounded validator_rewards read', async function(){
        const db = makeDb({ counters: sampleCounters() });
        await db.getRewardStats(config());
        const captured = calls(db);
        const rewardReads = captured.filter(call => /\bvalidator_rewards\b/.test(call.text));
        expect(rewardReads).to.have.length(1);
        expect(rewardReads[0].text).to.include('WHERE m.block_index >= ?');
        expect(rewardReads[0].args).to.deep.equal([1796385600, 490000]);
        expect(captured[0].text).to.match(/b\.block_time >= \?.*ORDER BY b\.block_time ASC, b\.block_index ASC LIMIT 1/);
        expect(captured[0].text).to.match(/t\.block_index \+ 1 FROM blocks t.*ORDER BY t\.block_index DESC LIMIT 1/);
        expect(captured[0].args).to.deep.equal([1795867200]);
    });

    it('has no unbounded or per-row validator reward lookup', async function(){
        const db = makeDb({ counters: dayCounters(600) });
        await db.getRewardStats(config());
        for(const call of calls(db)){
            if(!/\bvalidator_rewards\b/.test(call.text)) continue;
            const indexedWhere = /WHERE m\.block_index >= \?/.test(call.text);
            const indexWalk = /ORDER BY [^;]+ LIMIT \d+/.test(call.text);
            expect(indexedWhere || indexWalk, call.text).to.equal(true);
            expect(call.text).to.not.match(/WHERE m\.id\s*=\s*\?/);
        }
    });
});

describe('getRewardStats response semantics', function(){
    let clock;

    beforeEach(function(){
        readiness = { ready: { reward: true }, counting: [] };
        clock = sinon.useFakeTimers({ now: NOW_MS });
    });

    afterEach(function(){ clock.restore(); });

    it('folds totals, ordered reward types and 100 completed UTC days', async function(){
        const db = makeDb({ counters: sampleCounters() });
        const [body] = await db.getRewardStats(config());
        expect(body.rewards).to.equal(190);
        expect(body.rewards_24h).to.equal(4);
        expect(body.rewards_7d).to.equal(20);
        expect(body.by_type).to.deep.equal([
            { reward_type: 'anchor_bundle', rewards: 162, amount: '1620' },
            { reward_type: 'rollcall_publish', rewards: 14, amount: '140' },
            { reward_type: 'anchor_archive', rewards: 11, amount: '110' },
            { reward_type: 'anchor_BTC', rewards: 1, amount: '10' },
            { reward_type: 'anchor_DOGE', rewards: 1, amount: '10' },
            { reward_type: 'anchor_LTC', rewards: 1, amount: '10' }
        ]);
        expect(body.daily).to.have.length(100);
        expect(body.daily[0]).to.deep.equal({ day: '2026-08-27', rewards: 2 });
        expect(body.daily[99]).to.deep.equal({ day: '2026-12-04', rewards: 3 });
        expect(body.daily.reduce((sum, row) => sum + row.rewards, 0)).to.equal(5);
        expect(body).to.include({ days: 100 });
        expect(body.counting).to.deep.equal([]);
    });
});

describe('getRewardStats empty and readiness semantics', function(){
    let clock;

    beforeEach(function(){
        readiness = { ready: { reward: true }, counting: [] };
        clock = sinon.useFakeTimers({ now: NOW_MS });
    });

    afterEach(function(){ clock.restore(); });

    it('returns the exact zero shape for an empty reward table', async function(){
        const db = makeDb({ anchor: [{ block_index: 1 }], counters: [], windows: [{}] });
        const [body] = await db.getRewardStats(config());
        expect(body).to.deep.equal({
            rewards: 0,
            rewards_24h: 0,
            rewards_7d: 0,
            by_type: [],
            daily: Array.from({ length: 100 }, (unused, index) => ({
                day: new Date((TODAY_DAY - 100 + index) * 86400000).toISOString().slice(0, 10),
                rewards: 0
            })),
            days: 100,
            counting: []
        });
    });

    it('nulls counter sections and skips their statement while reward counting runs', async function(){
        readiness = { ready: { reward: false }, counting: ['reward'] };
        const db = makeDb();
        const [body] = await db.getRewardStats(config());
        expect(body).to.deep.equal({
            rewards: null,
            rewards_24h: 4,
            rewards_7d: 20,
            by_type: null,
            daily: null,
            days: 100,
            counting: ['reward']
        });
        expect(db.doQuery.callCount).to.equal(2);
        expect(calls(db).some(call => call.text.includes('stats_counts'))).to.equal(false);
    });
});
