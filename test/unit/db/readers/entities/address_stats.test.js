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

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', {
        mariadb: { createPool: () => ({}) }
    })
});

let readiness = { ready: { address: true }, counting: [] };
const addressStatsMethods = proxyquire('../../../../../src/db/readers/entities/stats/address_stats.js', {
    '../../../stats_read_model.js': { statsReadiness: async () => readiness }
});

const TIP = { block_index: 164400, block_time: 1764900000, last_action_time: 1764890000 };
const CUT_OFFSETS = [86400, 604800, 2592000, 7776000];

function flat(sql){
    return String(sql).replace(/\s+/g, ' ').trim();
}

function normalized(sql){
    return flat(sql).replace(/IN \((?:\?,?)+\)/g, 'IN (?)');
}

function config(){
    return makeConfig({ coin: 'TBTC', type: 'api', data: { method: 'getAddressStats' } });
}

function fixture(size){
    const count = size === 'large' ? 6 : 2;
    const newest = Array.from({ length: count }, (unused, index) => ({
        source_id: 90 - index,
        first_index: 900 - index,
        first_block: 164390 - index,
        first_time: 1764640000 - index * 100,
        address: 'address-' + (index + 1),
        first_action: 'ACTION-' + (index + 1)
    }));
    if(size === 'large'){
        newest[2].first_action = null;
        newest[4].first_time = null;
    }
    return {
        used: size === 'large' ? 5000 : 3,
        newest,
        actionCounts: newest.map((row, index) => ({
            source_id: row.source_id,
            actions: index + 2
        }))
    };
}

function makeDb(data = fixture('small'), options = {}){
    const configInfo = createConfigInfoStub();
    configInfo.env.EXPLORER_ADDRESS_STATS_CACHE_MS = '60000';
    const db = new Database({ configInfo, util: new Utility(configInfo), hubOperational: null });
    Object.defineProperty(db, 'getAddressStats',
        Object.getOwnPropertyDescriptor(addressStatsMethods, 'getAddressStats'));
    db._reorgGen = { TBTC: 0 };
    db.doQuery = sinon.stub().callsFake(async (cfg, query) => {
        const sql = flat(query);
        if(sql.includes('FROM blocks t')) return options.empty ? [] : [TIP];
        if(sql.includes('FROM stats_counts')) return [{
            scope: 'total', bucket: 'addresses_used',
            value: String(options.usedZero ? 0 : data.used), last_index: '164400'
        }, {
            scope: 'total', bucket: 'addresses_registered',
            value: '17', last_index: '164400'
        }];
        if(sql.includes('FROM stats_address s WHERE')) return [{
            h24: 2, d7: 5, d30: 9, d90: 40, first_action_time: 1756000000
        }];
        if(sql.includes('FROM stats_address s INNER JOIN')) return data.newest;
        if(sql.includes('FROM actions a WHERE')) return data.actionCounts;
        throw new Error('unexpected statement: ' + sql);
    });
    return db;
}

function calls(db){
    return db.doQuery.getCalls().map(call => ({
        text: flat(call.args[1]),
        normalized: normalized(call.args[1]),
        args: call.args[2] || []
    }));
}

async function cold(size){
    const db = makeDb(fixture(size));
    const [body] = await db.getAddressStats(config());
    return { db, body, captured: calls(db) };
}

describe('getAddressStats composition', function(){
    it('reaches Database.prototype through the entity reader', function(){
        expect(addressStatsMethods.getAddressStats).to.be.a('function');
        expect(Database.prototype.getAddressStats).to.be.a('function');
        expect(Object.prototype.hasOwnProperty.call(Database.prototype, 'getAddressStats')).to.equal(true);
    });
});

describe('getAddressStats statement plan', function(){
    beforeEach(function(){ readiness = { ready: { address: true }, counting: [] }; });

    for(const size of ['small', 'large']){
        it('uses the same five bulk statements for a ' + size + ' cold load', async function(){
            const { body, captured } = await cold(size);
            expect(captured).to.have.length(5);
            expect(captured.map(call => call.text)).to.deep.equal(
                Array.from(new Set(captured.map(call => call.text))));
            expect(captured[0].text).to.include('FROM blocks t');
            expect(captured[1].text).to.include('FROM stats_counts');
            expect(captured[2].text).to.include('FROM stats_address s WHERE');
            expect(captured[3].text).to.include('FROM stats_address s INNER JOIN');
            expect(captured[4].text).to.include('FROM actions a WHERE');
            expect(captured.some(call => /source_id\s*=\s*\?/.test(call.text))).to.equal(false);
            expect(captured.some(call => /address\s*=\s*\?/.test(call.text))).to.equal(false);
            expect(body.newest).to.have.length(size === 'large' ? 6 : 2);
        });
    }

    it('keeps normalized statement text and order independent of data size', async function(){
        const small = await cold('small');
        const large = await cold('large');
        expect(small.captured.map(call => call.normalized))
            .to.deep.equal(large.captured.map(call => call.normalized));
    });

    it('binds all four active cutoffs from the tip time', async function(){
        const { captured } = await cold('small');
        expect(captured[2].args).to.deep.equal(CUT_OFFSETS.map(offset => TIP.block_time - offset));
    });
});

describe('getAddressStats cache', function(){
    beforeEach(function(){ readiness = { ready: { address: true }, counting: [] }; });

    it('serves a warm call without statements and invalidates on reorg generation', async function(){
        const db = makeDb();
        await db.getAddressStats(config());
        await db.getAddressStats(config());
        expect(db.doQuery.callCount).to.equal(5);
        db._reorgGen.TBTC++;
        await db.getAddressStats(config());
        expect(db.doQuery.callCount).to.equal(10);
    });

    it('shares one five-statement promise between concurrent cold calls', async function(){
        const db = makeDb();
        const [left, right] = await Promise.all([
            db.getAddressStats(config()),
            db.getAddressStats(config())
        ]);
        expect(db.doQuery.callCount).to.equal(5);
        expect(left).to.deep.equal(right);
    });
});

describe('getAddressStats response semantics', function(){
    beforeEach(function(){ readiness = { ready: { address: true }, counting: [] }; });

    it('returns the exact ordered response and ranks newest senders', async function(){
        const { body } = await cold('small');
        expect(Object.keys(body)).to.deep.equal([
            'coin', 'tip', 'used_total', 'registered_total', 'first_action_time',
            'last_action_time', 'active', 'newest', 'counting'
        ]);
        expect(body).to.deep.equal({
            coin: 'TBTC',
            tip: { block: 164400, time: 1764900000 },
            used_total: 3,
            registered_total: 17,
            first_action_time: 1756000000,
            last_action_time: 1764890000,
            active: { h24: 2, d7: 5, d30: 9, d90: 40 },
            newest: fixture('small').newest.map((row, index) => ({
                rank: index + 1,
                address: row.address,
                first_action: row.first_action,
                first_block: row.first_block,
                first_time: row.first_time,
                actions: index + 2
            })),
            counting: []
        });
    });

    it('caps ranks at six and passes through null action and time values', async function(){
        const { body } = await cold('large');
        expect(body.newest.map(row => row.rank)).to.deep.equal([1, 2, 3, 4, 5, 6]);
        expect(body.newest).to.have.length(6);
        expect(body.newest[2].first_action).to.equal(null);
        expect(body.newest[4].first_time).to.equal(null);
    });

    it('returns the empty-chain shape after only the anchor statement', async function(){
        const db = makeDb(fixture('small'), { empty: true });
        const [body] = await db.getAddressStats(config());
        expect(db.doQuery.callCount).to.equal(1);
        expect(body).to.deep.equal({
            coin: 'TBTC', tip: { block: 0, time: 0 }, used_total: 0,
            registered_total: 0, first_action_time: null, last_action_time: null,
            active: { h24: 0, d7: 0, d30: 0, d90: 0 }, newest: [], counting: []
        });
    });

    it('stops after counters when no address has sent an action', async function(){
        const db = makeDb(fixture('small'), { usedZero: true });
        const [body] = await db.getAddressStats(config());
        expect(db.doQuery.callCount).to.equal(2);
        expect(body.used_total).to.equal(0);
        expect(body.registered_total).to.equal(17);
        expect(body.first_action_time).to.equal(null);
        expect(body.active).to.deep.equal({ h24: 0, d7: 0, d30: 0, d90: 0 });
        expect(body.newest).to.deep.equal([]);
    });
});

describe('getAddressStats readiness and bounded reads', function(){
    beforeEach(function(){ readiness = { ready: { address: true }, counting: [] }; });

    it('nulls address sections and skips their statements while counting', async function(){
        readiness = { ready: { address: false }, counting: ['address'] };
        const db = makeDb();
        const [body] = await db.getAddressStats(config());
        expect(db.doQuery.callCount).to.equal(1);
        expect(body.used_total).to.equal(null);
        expect(body.registered_total).to.equal(null);
        expect(body.first_action_time).to.equal(null);
        expect(body.active).to.equal(null);
        expect(body.newest).to.equal(null);
        expect(body.counting).to.deep.equal(['address']);
    });

    it('keeps every source-table read on an indexed predicate or bounded walk', async function(){
        const { captured } = await cold('large');
        expect(captured[0].text).to.match(/WHERE al\.source_id IS NOT NULL/);
        expect(captured[0].text).to.match(/ORDER BY al\.action_index DESC LIMIT 1/);
        expect(captured[3].text).to.match(/a0\.action_index=s\.first_action_index/);
        expect(captured[3].text).to.match(/ORDER BY s\.first_action_index DESC LIMIT 6/);
        expect(captured[4].text).to.match(/WHERE a\.source_id IN \(\?,\?,\?,\?,\?,\?\)/);
        expect(captured.every(call => !/\bFROM addresses\b/.test(call.text))).to.equal(true);
    });
});
