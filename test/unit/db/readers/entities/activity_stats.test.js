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
    './connection.js': proxyquire('../../../../../src/db/connection.js', {
        mariadb: { createPool: () => ({}) }
    })
});

let readiness = { ready: { address: true }, counting: [] };
const activityStatsMethods = proxyquire('../../../../../src/db/readers/entities/activity_stats.js', {
    '../../stats_read_model.js': { statsReadiness: async () => readiness }
});

const TIP = { block_index: 68139589, block_time: 1796520000 };
const FROM_TIME = 1794009600;
const FROM_DAY = FROM_TIME / 86400;

function flat(sql){
    return String(sql).replace(/\s+/g, ' ').trim();
}

function config(){
    return makeConfig({ coin: 'TDOGE', type: 'api', data: { method: 'getActivityStats' } });
}

function fixture(size){
    if(size === 'small') return {
        mix: [
            { action: 'PRICE', day: FROM_DAY, actions: 840 },
            { action: 'ANCHOR', day: FROM_DAY + 1, actions: 96 }
        ],
        recent: { actions_30d: 936, actions_7d: 220, actions_24h: 29 },
        senders: { senders_30d: 3, senders_7d: 2, senders_24h: 1 }
    };
    const mix = [];
    let total = 0;
    for(let action = 0; action < 25; action++){
        for(let day = 0; day < 30; day++){
            const actions = action + day + 1;
            total += actions;
            mix.push({ action: 'TYPE' + String(action).padStart(2, '0'), day: FROM_DAY + day, actions });
        }
    }
    return {
        mix,
        recent: { actions_30d: total, actions_7d: 900, actions_24h: 150 },
        senders: { senders_30d: 500, senders_7d: 300, senders_24h: 100 }
    };
}

function anchor(options){
    const missing = options.nullCutoffs;
    return {
        ...TIP,
        block_24h: missing ? null : 68138000,
        block_7d: missing ? null : 68130000,
        block_30d: missing ? null : 68100000
    };
}

function makeDb(data = fixture('small'), options = {}){
    const configInfo = createConfigInfoStub();
    configInfo.env.EXPLORER_ACTIVITY_STATS_CACHE_MS = '60000';
    const db = new Database({ configInfo, util: new Utility(configInfo), hubOperational: null });
    Object.defineProperty(db, 'getActivityStats',
        Object.getOwnPropertyDescriptor(activityStatsMethods, 'getActivityStats'));
    db._reorgGen = { TDOGE: 0 };
    db.doQuery = sinon.stub().callsFake(async (cfg, query) => {
        const sql = flat(query);
        if(sql.includes('FROM blocks t')) return options.empty ? [] : [anchor(options)];
        if(sql.includes('GROUP BY ia.action, day')) return data.mix;
        if(sql.includes('COUNT(*) AS actions_30d')) return [data.recent];
        if(sql.includes('FROM stats_address s')) return [data.senders];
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

function sum(rows, key){
    return rows.reduce((total, row) => total + row[key], 0);
}

describe('getActivityStats composition', function(){
    it('reaches Database.prototype through the entity reader', function(){
        expect(Database.prototype.getActivityStats).to.be.a('function');
    });
});

describe('getActivityStats statement plan and cache', function(){
    beforeEach(function(){ readiness = { ready: { address: true }, counting: [] }; });

    for(const size of ['small', 'large']){
        it('uses the same four bulk statements for a ' + size + ' cold load', async function(){
            const db = makeDb(fixture(size));
            const [body] = await db.getActivityStats(config());
            const captured = calls(db);
            expect(captured).to.have.length(4);
            expect(captured.map(call => call.text)).to.deep.equal(
                Array.from(new Set(captured.map(call => call.text))));
            expect(captured[0].text).to.include('FROM blocks t');
            expect(captured[1].text).to.include('GROUP BY ia.action, day');
            expect(captured[2].text).to.include('COUNT(*) AS actions_30d');
            expect(captured[3].text).to.include('FROM stats_address s');
            expect(captured.some(call => /ia\.action\s*=\s*\?/.test(call.text))).to.equal(false);
            expect(captured.some(call => /FLOOR\(b\.block_time \/ 86400\)\s*=\s*\?/.test(call.text)))
                .to.equal(false);
            expect(body.by_type).to.have.length(size === 'small' ? 2 : 25);
            expect(body.days).to.have.length(30);
        });
    }

    it('keeps statement text and order independent of data size', async function(){
        const small = makeDb(fixture('small'));
        const large = makeDb(fixture('large'));
        await small.getActivityStats(config());
        await large.getActivityStats(config());
        expect(calls(small).map(call => call.text)).to.deep.equal(calls(large).map(call => call.text));
    });

    it('serves warm calls from cache and invalidates on reorg generation', async function(){
        const db = makeDb();
        await db.getActivityStats(config());
        await db.getActivityStats(config());
        expect(db.doQuery.callCount).to.equal(4);
        db._reorgGen.TDOGE++;
        await db.getActivityStats(config());
        expect(db.doQuery.callCount).to.equal(8);
    });

    it('shares one four-statement promise between concurrent cold calls', async function(){
        const db = makeDb();
        const [left, right] = await Promise.all([
            db.getActivityStats(config()),
            db.getActivityStats(config())
        ]);
        expect(db.doQuery.callCount).to.equal(4);
        expect(left).to.deep.equal(right);
    });
});

describe('getActivityStats response semantics', function(){
    beforeEach(function(){ readiness = { ready: { address: true }, counting: [] }; });

    it('returns the empty-chain shape after only the anchor statement', async function(){
        const db = makeDb(fixture('small'), { empty: true });
        const [body] = await db.getActivityStats(config());
        expect(db.doQuery.callCount).to.equal(1);
        expect(body).to.deep.equal({
            coin: 'TDOGE',
            tip: { block: 0, time: 0 },
            window: { days: 30, from_time: 0, to_time: 0 },
            recent: {
                h24: { actions: 0, senders: 0 },
                d7: { actions: 0, senders: 0 },
                d30: { actions: 0, senders: 0 }
            },
            by_type: [], days: [], counting: []
        });
    });

    it('orders types, zero-fills days and preserves both sum rules', async function(){
        const db = makeDb();
        const [body] = await db.getActivityStats(config());
        expect(body.coin).to.equal('TDOGE');
        expect(body.tip).to.deep.equal({ block: TIP.block_index, time: TIP.block_time });
        expect(body.window).to.deep.equal({ days: 30, from_time: FROM_TIME, to_time: TIP.block_time });
        expect(body.by_type).to.deep.equal([
            { action: 'PRICE', count: 840 },
            { action: 'ANCHOR', count: 96 }
        ]);
        expect(body.days).to.have.length(30);
        expect(body.days[0]).to.deep.equal({ t: FROM_TIME, count: 840 });
        expect(body.days[1]).to.deep.equal({ t: FROM_TIME + 86400, count: 96 });
        expect(body.days[29]).to.deep.equal({ t: FROM_TIME + 29 * 86400, count: 0 });
        expect(sum(body.by_type, 'count')).to.equal(body.recent.d30.actions);
        expect(sum(body.days, 'count')).to.equal(body.recent.d30.actions);
        expect(body.recent).to.deep.equal({
            h24: { actions: 29, senders: 1 },
            d7: { actions: 220, senders: 2 },
            d30: { actions: 936, senders: 3 }
        });
        expect(body.counting).to.deep.equal([]);
    });
});

describe('getActivityStats response boundaries', function(){
    beforeEach(function(){ readiness = { ready: { address: true }, counting: [] }; });

    it('clamps out-of-window mix rows to the nearest day', async function(){
        const data = fixture('small');
        data.mix = [
            { action: 'EARLY', day: FROM_DAY - 3, actions: 4 },
            { action: 'LATE', day: FROM_DAY + 35, actions: 7 }
        ];
        data.recent.actions_30d = 11;
        const [body] = await makeDb(data).getActivityStats(config());
        expect(body.days[0].count).to.equal(4);
        expect(body.days[29].count).to.equal(7);
        expect(sum(body.days, 'count')).to.equal(11);
    });

    it('binds tip plus one for every missing cutoff', async function(){
        const db = makeDb(fixture('small'), { nullCutoffs: true });
        await db.getActivityStats(config());
        expect(calls(db)[1].args).to.deep.equal([TIP.block_index + 1]);
        expect(calls(db)[2].args).to.deep.equal([
            TIP.block_index + 1, TIP.block_index + 1, TIP.block_index + 1
        ]);
    });
});

describe('getActivityStats readiness and bounded reads', function(){
    beforeEach(function(){ readiness = { ready: { address: true }, counting: [] }; });

    it('nulls sender sections and skips their statement while address counts build', async function(){
        readiness = { ready: { address: false }, counting: ['address'] };
        const db = makeDb();
        const [body] = await db.getActivityStats(config());
        expect(db.doQuery.callCount).to.equal(3);
        expect(calls(db).some(call => call.text.includes('stats_address'))).to.equal(false);
        expect(body.recent.h24.senders).to.equal(null);
        expect(body.recent.d7.senders).to.equal(null);
        expect(body.recent.d30.senders).to.equal(null);
        expect(body.recent.d30.actions).to.equal(936);
        expect(body.counting).to.deep.equal(['address']);
    });

    it('keeps every source-table statement on an indexed range or bounded walk', async function(){
        const db = makeDb(fixture('large'));
        await db.getActivityStats(config());
        const captured = calls(db);
        const actionReads = captured.filter(call => call.text.includes('FROM actions a1'));
        expect(actionReads).to.have.length(2);
        for(const call of actionReads)
            expect(call.text).to.match(/WHERE a1\.block_index >= \?/);
        const addressRead = captured.find(call => call.text.includes('FROM stats_address s'));
        expect(addressRead.text).to.match(/WHERE s\.last_time >= \?/);
        expect(captured[0].text).to.match(/ORDER BY t\.block_index DESC LIMIT 1/);
    });
});
