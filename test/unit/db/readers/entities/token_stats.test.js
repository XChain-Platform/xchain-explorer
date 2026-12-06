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

const fs = require('fs');
const path = require('path');
const proxyquire = require('proxyquire');
const sinon = require('sinon');
const { expect } = require('chai');

const Utility = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');
const { siblingCheckout, skipOrFail } = require('../../../../helpers/sibling_checkout.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

let readiness = { ready: { token: true }, counting: [] };
const tokenStatsMethods = proxyquire('../../../../../src/db/readers/entities/token_stats.js', {
    '../../stats_read_model.js': { statsReadiness: async () => readiness }
});

function flat(sql){
    return String(sql).replace(/\s+/g, ' ').trim();
}

function normalized(sql){
    return flat(sql).replace(/IN \((?:\?,?)+\)/g, 'IN (?)');
}

function config(){
    return makeConfig({ coin: 'TBTC', type: 'api', data: { method: 'getTokenStats', search: null } });
}

function token(id, extras = {}){
    return {
        board: 'ids', tick_id: id, action_index: 1000 + id, tick: 'TOKEN' + id,
        supply: String(id * 100), max_supply: String(id * 1000), decimals: 0,
        block_index: 150000 + id, block_time: 1760000000 + id,
        ...extras
    };
}

function fixture(size){
    const count = size === 'large' ? 60 : 3;
    const boardCount = size === 'large' ? 10 : 3;
    const boards = [];
    for(let id = 1; id <= boardCount; id++){
        boards.push({ board: 'held', tick_id: id, n: String(1000 - id) });
        boards.push({ board: 'dispensed', tick_id: id, n: String(100 - id) });
        boards.push({ board: 'supply', tick_id: id, n: String(100000 - id) });
    }
    const activity = [];
    for(let id = 1; id <= count; id++){
        const days = size === 'large' ? 7 : 2;
        for(let day = 0; day < days; day++) activity.push({ tick_id: id, day, actions: id + day });
    }
    const tokens = [];
    for(let id = 1; id <= count; id++) tokens.push(token(id));
    const newest = [];
    for(let id = 1; id <= Math.min(10, count); id++) newest.push(token(id, {
        board: 'new', action_index: 2000 + id
    }));
    return { boards, activity, tokens: newest.concat(tokens) };
}

function makeDb(data = fixture('small'), options = {}){
    const configInfo = createConfigInfoStub();
    configInfo.env.EXPLORER_TOKEN_STATS_CACHE_MS = '60000';
    const db = new Database({ configInfo, util: new Utility(configInfo), hubOperational: null });
    Object.defineProperty(db, 'getTokenStats', Object.getOwnPropertyDescriptor(tokenStatsMethods, 'getTokenStats'));
    db._reorgGen = { TBTC: 0 };
    db.doQuery = sinon.stub().callsFake(async (cfg, query) => {
        const sql = flat(query);
        if(sql.includes('FROM blocks t')) return options.empty ? [] : [{
            block_index: 164400, block_time: 1764900000, window_from: 164000
        }];
        if(sql.includes('FROM stats_counts')) return options.empty ? [] : (options.counts || [
            { scope: 'total', bucket: 'tokens', value: '33', last_index: '164400' }
        ]);
        if(sql.includes('FROM stats_token s')) return data.boards;
        if(sql.includes('FROM actions a1')) return data.activity;
        if(sql.includes('FROM tokens m')) return options.empty ? [] : data.tokens;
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

describe('getTokenStats statement plan and cache', function(){
    beforeEach(function(){ readiness = { ready: { token: true }, counting: [] }; });

    for(const size of ['small', 'large']){
        it('uses the same five bulk statements for a ' + size + ' cold load', async function(){
            const db = makeDb(fixture(size));
            const [body] = await db.getTokenStats(config());
            const captured = calls(db);

            expect(captured).to.have.length(5);
            expect(captured.map(c => c.text)).to.deep.equal(Array.from(new Set(captured.map(c => c.text))));
            expect(captured[0].text).to.include('FROM blocks t');
            expect(captured[1].text).to.include('FROM stats_counts');
            expect(captured[2].text).to.include('FROM stats_token s');
            expect(captured[3].text).to.include('FROM actions a1');
            expect(captured[4].text).to.include('FROM tokens m');
            expect(captured.some(c => /tick_id\s*=\s*\?/.test(c.text))).to.equal(false);
            expect(body.counting).to.deep.equal([]);
            expect(body.top_by_holders).to.have.length(size === 'large' ? 10 : 3);
            expect(body.top_by_dispenses).to.have.length(size === 'large' ? 10 : 3);
            expect(body.top_by_supply).to.have.length(size === 'large' ? 10 : 3);
            expect(body.top_by_activity).to.have.length(size === 'large' ? 10 : 3);
        });
    }

    it('keeps normalized SQL text and order independent of data size', async function(){
        const small = makeDb(fixture('small'));
        const large = makeDb(fixture('large'));
        await small.getTokenStats(config());
        await large.getTokenStats(config());
        expect(calls(small).map(c => c.normalized)).to.deep.equal(calls(large).map(c => c.normalized));
    });

    it('serves a warm call without statements and invalidates on reorg generation', async function(){
        const db = makeDb();
        await db.getTokenStats(config());
        expect(db.doQuery.callCount).to.equal(5);
        await db.getTokenStats(config());
        expect(db.doQuery.callCount).to.equal(5);
        db._reorgGen.TBTC++;
        await db.getTokenStats(config());
        expect(db.doQuery.callCount).to.equal(10);
    });

    it('shares one five-statement promise between concurrent cold calls', async function(){
        const db = makeDb();
        const [left, right] = await Promise.all([db.getTokenStats(config()), db.getTokenStats(config())]);
        expect(db.doQuery.callCount).to.equal(5);
        expect(left).to.deep.equal(right);
    });
});

describe('getTokenStats response semantics', function(){
    beforeEach(function(){ readiness = { ready: { token: true }, counting: [] }; });

    it('answers the exact empty-chain shape while preserving the five-statement schema canary', async function(){
        const db = makeDb(fixture('small'), { empty: true });
        const [body] = await db.getTokenStats(config());
        expect(db.doQuery.callCount).to.equal(5);
        expect(calls(db)[3].args).to.deep.equal([-604800, 1]);
        expect(body.window.from_time).to.equal(body.window.to_time - 604800);
        expect(body).to.deep.equal({
            coin: 'TBTC',
            tip: { block: 0, time: 0 },
            window: { days: 7, from_time: -604800, to_time: 0 },
            tokens_total: 0,
            top_by_holders: [],
            newest: [],
            top_by_activity: [],
            top_by_dispenses: [],
            top_by_supply: [],
            counting: []
        });
    });

    it('ranks, caps, clamps days, sums actions and drops ranked ids without tokens', async function(){
        const data = fixture('large');
        data.activity = [
            { tick_id: 1, day: -2, actions: 2 },
            { tick_id: 1, day: 9, actions: 4 },
            { tick_id: 2, day: 3, actions: 5 },
            { tick_id: 999, day: 2, actions: 999 }
        ];
        data.tokens = data.tokens.filter(row => Number(row.tick_id) !== 999);
        data.tokens.find(row => row.board === 'ids' && row.tick_id === 1).supply = '1e+21';
        const db = makeDb(data);
        const [body] = await db.getTokenStats(config());

        expect(body.top_by_activity.map(row => row.tick)).to.deep.equal(['TOKEN1', 'TOKEN2']);
        expect(body.top_by_activity[0]).to.include({ rank: 1, actions: 6, supply: '1000000000000000000000' });
        expect(body.top_by_activity[0].daily).to.deep.equal([2, 0, 0, 0, 0, 0, 4]);
        for(const key of ['top_by_holders', 'newest', 'top_by_activity', 'top_by_dispenses', 'top_by_supply'])
            expect(body[key].length).to.be.at.most(10);
        for(const key of ['top_by_holders', 'newest', 'top_by_activity', 'top_by_dispenses', 'top_by_supply'])
            expect(body[key].map(row => row.rank)).to.deep.equal(body[key].map((row, index) => index + 1));
    });
});

describe('getTokenStats response semantics', function(){
    beforeEach(function(){ readiness = { ready: { token: true }, counting: [] }; });

    it('nulls stats-backed sections and skips their statements while token counting is incomplete', async function(){
        readiness = { ready: { token: false }, counting: ['token'] };
        const db = makeDb();
        const [body] = await db.getTokenStats(config());
        expect(body.tokens_total).to.equal(null);
        expect(body.top_by_holders).to.equal(null);
        expect(body.top_by_dispenses).to.equal(null);
        expect(body.top_by_supply).to.equal(null);
        expect(body.counting).to.deep.equal(['token']);
        expect(db.doQuery.callCount).to.equal(3);
        expect(calls(db).some(c => c.text.includes('stats_counts'))).to.equal(false);
        expect(calls(db).some(c => c.text.includes('stats_token'))).to.equal(false);
    });

    it('never restores an unbounded balances, dispenses or tokens scan', async function(){
        const db = makeDb(fixture('large'));
        await db.getTokenStats(config());
        for(const call of calls(db)){
            expect(call.text).to.not.match(/\bFROM balances\b/);
            expect(call.text).to.not.match(/\bFROM dispenses\b/);
        }
        const tokenSql = calls(db).find(call => call.text.includes('FROM tokens m')).text;
        expect(tokenSql).to.match(/FROM tokens m .*ORDER BY m\.action_index DESC LIMIT 10/);
        expect(tokenSql).to.match(/FROM tokens m .*WHERE m\.tick_id IN \(/);
    });
});

describe('getTokenStats SQL against indexer DDL', function(){
    const ddlDir = path.join(__dirname, '..', '..', '..', '..', '..', '..', 'xchain-indexer', 'src', 'sql');
    const tables = ['tokens', 'stats_token', 'stats_counts', 'actions', 'mappings_actions', 'blocks', 'index_tickers'];
    let columns;

    before(function(){
        for(const table of tables){
            const verdict = siblingCheckout(__dirname, path.join(ddlDir, table + '.sql'));
            if(!verdict.usable) return skipOrFail(this, verdict, 'the token-stats SQL schema guard');
        }
        columns = {};
        for(const table of tables){
            const ddl = fs.readFileSync(path.join(ddlDir, table + '.sql'), 'utf8');
            const match = ddl.match(new RegExp('CREATE TABLE ' + table + ' \\(([\\s\\S]*?)\\)\\s*(?:ENGINE|;)'));
            expect(match, table + ' CREATE TABLE').to.not.equal(null);
            columns[table] = new Set(match[1].split('\n').map(line => line.trim())
                .filter(line => /^[a-z_]+\s/i.test(line)).map(line => line.split(/\s+/)[0]));
        }
    });

    it('names only columns present on every aliased real table', async function(){
        const db = makeDb(fixture('large'));
        await db.getTokenStats(config());
        for(const call of calls(db)){
            const aliases = {};
            for(const match of call.text.matchAll(/(?:FROM|JOIN)\s+(\w+)\s+(\w+)/g))
                aliases[match[2]] = match[1];
            for(const match of call.text.matchAll(/\b(\w+)\.(\w+)\b/g)){
                const table = aliases[match[1]];
                if(!table) continue;
                expect(columns[table], table).to.be.instanceOf(Set);
                expect(columns[table].has(match[2]), table + '.' + match[2]).to.equal(true);
            }
        }
    });
});
