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
const statsCounts = require('../../../../../src/db/stats_counts.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', {
        mariadb: { createPool: () => ({}) }
    })
});

let readiness = { ready: { market: true, order: true }, counting: [] };
let topQueries = [];
async function readTopCounts(db, cfg, options){
    const tracked = { doQuery: async (config, sql, args) => {
        topQueries.push({ text: flat(sql), args, options });
        return await db.doQuery(config, sql, args);
    } };
    return await statsCounts.readTopCounts(tracked, cfg, options);
}
const marketStatsMethods = proxyquire('../../../../../src/db/readers/markets/market_stats.js', {
    '../../stats_read_model.js': { statsReadiness: async () => readiness },
    '../../stats_counts.js': { readStatsCounts: statsCounts.readStatsCounts, readTopCounts }
});

function flat(sql){
    return String(sql).replace(/\s+/g, ' ').trim();
}

function normalized(sql){
    return flat(sql).replace(/IN \((?:\?,?)+\)/g, 'IN (?)');
}

function config(){
    return makeConfig({ coin: 'TDOGE', type: 'api', data: { method: 'getMarketStats' } });
}

function marketRow(id){
    const row = {
        id, tick1_id: id, tick2_id: id + 100, tick1: 'TOKEN' + id, tick2: 'QUOTE' + id,
        tick1_price: String(id), tick1_bid: String(id), tick1_ask: String(id),
        tick1_24hr_change: String(id % 2 ? -id : id), tick1_24hr_volume: String(id * 10),
        tick2_price: String(id * 2), tick2_bid: String(id * 2 - 0.5),
        tick2_ask: String(id * 2 + 0.5), tick2_24hr_change: String(id % 2 ? -id : id),
        tick2_24hr_volume: String(id)
    };
    if(id === 5) Object.assign(row, {
        tick1: 'CHIGUIREITOR', tick2: 'VILLAR', tick2_price: '2',
        tick2_bid: '1.5', tick2_ask: '1.5', tick2_24hr_change: '0', tick1_24hr_volume: '0'
    });
    if(id === 10) row.tick2_price = '2e-10';
    return row;
}

function largeFixture(){
    const rows = Array.from({ length: 60 }, (value, index) => marketRow(index + 1));
    for(const id of [4, 6]) rows[id - 1].tick1_id = 0;
    for(const id of [7, 8]) rows[id - 1].tick2_id = 0;
    rows[0].tick1_24hr_volume = '50';
    rows[1].tick1_24hr_volume = '50';
    rows[8].tick2_24hr_change = '0';
    rows[24].tick2_24hr_change = '25';
    rows[29].tick2_24hr_change = '-30';
    const active = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 25, 30];
    const nativeVolume = rows.filter(row => active.includes(row.id)).reduce((sum, row) => {
        if(row.tick1_id === 0) return sum + Number(row.tick1_24hr_volume);
        if(row.tick2_id === 0) return sum + Number(row.tick2_24hr_volume);
        return sum;
    }, 0);
    const ranked = {
        priced: Array.from({ length: 10 }, (value, index) => 20 - index),
        volume: [2, 1, 4, 5, 6],
        movers: [30, 25, 12, 11, 10],
        newest: [60, 59, 58, 57, 56]
    };
    return {
        rows, ranked, active, nativeVolume,
        counts: { markets: '60', markets_priced: '20', markets_active: '12',
            markets_native_volume_24h: String(nativeVolume), order_matches: '8' },
        trade: { action_index: 4352, give_tick: 'CHIGUIREITOR', get_tick: 'VILLAR',
            give_amount: '2', get_amount: '1', block_index: 67962552, block_time: 1791067539 }
    };
}

function smallFixture(){
    return {
        rows: [marketRow(1), marketRow(2), marketRow(3)],
        ranked: { priced: [1], volume: [], movers: [], newest: [3, 2, 1] },
        counts: { markets: '3', markets_priced: '1', markets_active: '0',
            markets_native_volume_24h: '0', order_matches: '0' },
        trade: null
    };
}

function rankingRows(sql, data){
    const out = [];
    for(const [leg, ids] of Object.entries(data.ranked)){
        if(sql.includes("'" + leg + "' AS leg"))
            out.push(...ids.map(market_id => ({ leg, market_id })));
    }
    return out;
}

function countRows(data){
    return Object.entries(data.counts).map(([bucket, value]) => ({
        scope: 'total', bucket, value, last_index: '67990000'
    }));
}

function queryResult(sql, args, data, options){
    if(sql.includes('FROM blocks b'))
        return options.empty ? [] : [{ block_index: 67990000, block_time: 1796510739 }];
    if(sql.includes('FROM stats_counts')) return options.empty ? [] : countRows(data);
    if(sql.includes("AS leg, market_id") || sql.includes("'newest' AS leg"))
        return options.empty ? [] : rankingRows(sql, data);
    if(sql.includes('FROM order_matches m')) return options.empty || !data.trade ? [] : [data.trade];
    if(sql.includes('WHERE m.id IN')){
        const selected = new Set(args.map(Number));
        return data.rows.filter(row => selected.has(row.id)).map(row => ({ ...row }));
    }
    if(sql.includes('count(*) as total')) return [{ total: 1 }];
    if(sql.includes('m.tick1_24hr_price')) return [{ ...data.rows[0] }];
    throw new Error('unexpected statement: ' + sql);
}

function makeDb(data = smallFixture(), options = {}){
    const configInfo = createConfigInfoStub();
    configInfo.env.EXPLORER_MARKET_STATS_CACHE_MS = '60000';
    const db = new Database({ configInfo, util: new Utility(configInfo) });
    Object.defineProperty(db, 'getMarketStats',
        Object.getOwnPropertyDescriptor(marketStatsMethods, 'getMarketStats'));
    db._reorgGen = { TDOGE: 0 };
    db.doQuery = sinon.stub().callsFake(async (cfg, query, args = []) =>
        queryResult(flat(query), args, data, options));
    return db;
}

function calls(db){
    return db.doQuery.getCalls().map(call => ({
        text: flat(call.args[1]), normalized: normalized(call.args[1]), args: call.args[2] || []
    }));
}

function expectRanks(rows){
    expect(rows.map(row => row.rank)).to.deep.equal(rows.map((row, index) => index + 1));
}

function expectRankingStatement(text){
    expect(text).to.equal(
        "(SELECT 'priced' AS leg, market_id FROM stats_market " +
        'WHERE priced=1 ORDER BY market_id DESC LIMIT 10) UNION ALL ' +
        "(SELECT 'volume' AS leg, market_id FROM stats_market " +
        'WHERE active=1 ORDER BY volume_num DESC, market_id DESC LIMIT 5) UNION ALL ' +
        "(SELECT 'movers' AS leg, market_id FROM stats_market WHERE active=1 AND " +
        'abs_change_num > 0 ORDER BY abs_change_num DESC, market_id DESC LIMIT 5) UNION ALL ' +
        "(SELECT 'newest' AS leg, id AS market_id FROM markets ORDER BY id DESC LIMIT 5)");
}

function expectTopQueries(){
    expect(topQueries.map(query => query.text)).to.deep.equal([
        'SELECT bucket, value, last_index FROM stats_counts WHERE scope=? ' +
            'ORDER BY value DESC, last_index DESC LIMIT ?',
        'SELECT bucket, value, last_index FROM stats_counts WHERE scope=? ' +
            'ORDER BY value DESC, last_index DESC LIMIT ?',
        'SELECT bucket, value, last_index FROM stats_counts WHERE scope=? AND value >= ? ' +
            'ORDER BY value DESC, last_index DESC LIMIT ?'
    ]);
    expect(topQueries.map(query => query.args)).to.deep.equal([
        ['market_priced', 10], ['market_volume', 5], ['market_change', '0', 5]
    ]);
}

describe('getMarketStats statement plan and cache', function(){
    beforeEach(function(){
        readiness = { ready: { market: true, order: true }, counting: [] };
        topQueries = [];
    });

    for(const size of ['small', 'large']){
        it('uses the same five bulk statements for a ' + size + ' cold load', async function(){
            const db = makeDb(size === 'large' ? largeFixture() : smallFixture());
            const [body] = await db.getMarketStats(config());
            const captured = calls(db);
            expect(captured).to.have.length(5);
            expect(captured.map(call => call.text)).to.deep.equal(
                Array.from(new Set(captured.map(call => call.text))));
            expect(captured[0].text).to.include('FROM blocks b');
            expect(captured[1].text).to.include('FROM stats_counts');
            expect(captured[2].text).to.include("'priced' AS leg");
            expectRankingStatement(captured[2].text);
            expectTopQueries();
            expect(captured[3].text).to.include('FROM order_matches m');
            expect(captured[4].text).to.include('WHERE m.id IN');
            expect(captured[4].args).to.have.length.at.most(25);
            expect(captured.filter(call => call.args.length)).to.deep.equal([captured[4]]);
            expect(body.counting).to.deep.equal([]);
        });
    }

    it('keeps normalized SQL text and order independent of data size', async function(){
        const small = makeDb(smallFixture());
        const large = makeDb(largeFixture());
        await small.getMarketStats(config());
        await large.getMarketStats(config());
        expect(calls(small).map(call => call.normalized))
            .to.deep.equal(calls(large).map(call => call.normalized));
    });

    it('serves warm, reorg-invalidated and concurrent calls with bounded loads', async function(){
        const db = makeDb();
        await db.getMarketStats(config());
        await db.getMarketStats(config());
        expect(db.doQuery.callCount).to.equal(5);
        db._reorgGen.TDOGE++;
        await db.getMarketStats(config());
        expect(db.doQuery.callCount).to.equal(10);
        const concurrent = makeDb();
        const [left, right] = await Promise.all([
            concurrent.getMarketStats(config()), concurrent.getMarketStats(config())
        ]);
        expect(concurrent.doQuery.callCount).to.equal(5);
        expect(left).to.deep.equal(right);
    });
});

describe('getMarketStats response semantics', function(){
    beforeEach(function(){
        readiness = { ready: { market: true, order: true }, counting: [] };
    });

    it('answers the exact empty-chain shape in four statements', async function(){
        const db = makeDb(smallFixture(), { empty: true });
        const [body] = await db.getMarketStats(config());
        expect(db.doQuery.callCount).to.equal(4);
        expect(body).to.deep.equal({
            coin: 'TDOGE', tip: { block: 0, time: 0 }, markets_total: 0,
            priced_total: 0, active_24h_total: 0, fills_total: 0,
            native_volume_24h: '0', top_volume: [], movers: [], priced: [],
            newest: [], last_trade: null, counting: []
        });
        expect(calls(db).some(call => call.text.includes('WHERE m.id IN'))).to.equal(false);
    });

    it('nulls unavailable families and skips their stats statements', async function(){
        readiness = { ready: { market: false, order: false }, counting: ['market', 'order'] };
        const db = makeDb();
        const [body] = await db.getMarketStats(config());
        for(const key of ['markets_total', 'priced_total', 'active_24h_total',
            'native_volume_24h', 'top_volume', 'movers', 'priced', 'fills_total'])
            expect(body[key], key).to.equal(null);
        expect(body.counting).to.deep.equal(['market', 'order']);
        expect(calls(db).some(call => call.text.includes('stats_counts'))).to.equal(false);
        expect(calls(db).some(call => call.text.includes('stats_market'))).to.equal(false);
        expect(body.newest).to.have.length(3);
    });

    it('keeps market and order readiness independent', async function(){
        readiness = { ready: { market: false, order: true }, counting: ['market'] };
        const [orderReady] = await makeDb().getMarketStats(config());
        expect(orderReady.markets_total).to.equal(null);
        expect(orderReady.fills_total).to.equal(0);
        readiness = { ready: { market: true, order: false }, counting: ['order'] };
        const [marketReady] = await makeDb().getMarketStats(config());
        expect(marketReady.markets_total).to.equal(3);
        expect(marketReady.fills_total).to.equal(null);
    });

});

describe('getMarketStats ranked boards', function(){
    beforeEach(function(){
        readiness = { ready: { market: true, order: true }, counting: [] };
    });

    it('caps and ranks each board using indexed statement order', async function(){
        const data = largeFixture();
        const db = makeDb(data);
        const [body] = await db.getMarketStats(config());
        const ranking = calls(db)[2].text;
        expect(body.priced).to.have.length(10);
        expect(body.top_volume).to.have.length(5);
        expect(body.movers).to.have.length(5);
        expect(body.newest).to.have.length(5);
        for(const key of ['priced', 'top_volume', 'movers', 'newest']) expectRanks(body[key]);
        expect(body.top_volume.slice(0, 2).map(row => row.id)).to.deep.equal([2, 1]);
        expect(body.top_volume[0].volume_24h).to.equal(body.top_volume[1].volume_24h);
        expect(body.movers.slice(0, 2).map(row => row.change_24h)).to.deep.equal(['-30', '25']);
        expect(body.movers.map(row => row.id)).to.not.include(9);
        expect(ranking).to.include('WHERE active=1 ORDER BY volume_num DESC, market_id DESC LIMIT 5');
        expect(ranking).to.include('WHERE active=1 AND abs_change_num > 0 ORDER BY abs_change_num DESC, market_id DESC LIMIT 5');
        expect(data.rows.filter(row => row.tick1_id === 0)).to.have.length(2);
        expect(data.rows.filter(row => row.tick2_id === 0)).to.have.length(2);
        expect(body.native_volume_24h).to.equal(String(data.nativeVolume));
    });
});

describe('getMarketStats market and trade orientation', function(){
    beforeEach(function(){
        readiness = { ready: { market: true, order: true }, counting: [] };
    });

    it('orients figures like getMarkets and expands stored exponents', async function(){
        const data = largeFixture();
        const db = makeDb(data);
        const [body] = await db.getMarketStats(config());
        const exponent = body.movers.find(row => row.id === 10);
        expect(exponent.price).to.equal('0.0000000002');
        const source = data.rows[0];
        db.doQuery.resetHistory();
        const [listed] = await db.getMarkets(makeConfig({
            coin: 'TDOGE', data: { search: null, sql: {
                order: 'DESC', limit: 100, where: { data: 'm.id IS NOT NULL', offset: '' }
            } }
        }));
        const entry = body.top_volume.find(row => row.id === source.id);
        expect([entry.tick1, entry.tick2, entry.price, entry.bid, entry.ask,
            entry.change_24h, entry.volume_24h]).to.deep.equal([
            listed[0].tick1, listed[0].tick2, listed[0].tick1_price, listed[0].tick1_bid,
            listed[0].tick1_ask, listed[0].tick1_24hr_change, listed[0].tick2_24hr_volume
        ]);
    });

    it('orients both last-trade directions and returns null without a row', async function(){
        const data = largeFixture();
        const [sell] = await makeDb(data).getMarketStats(config());
        expect(sell.last_trade).to.deep.equal({
            market_id: 5, tick1: 'VILLAR', tick2: 'CHIGUIREITOR', type: 'sell',
            price: '2', amount: '1', action_index: 4352,
            block_index: 67962552, block_time: 1791067539
        });
        data.trade = { ...data.trade, give_tick: 'VILLAR', get_tick: 'CHIGUIREITOR',
            give_amount: '1', get_amount: '2' };
        const [buy] = await makeDb(data).getMarketStats(config());
        expect(buy.last_trade).to.include({ market_id: 5, type: 'buy', price: '2', amount: '1' });
        data.trade = { ...data.trade, give_tick: 'UNKNOWN', get_tick: 'OTHER' };
        const [unmatched] = await makeDb(data).getMarketStats(config());
        expect(unmatched.last_trade).to.include({
            market_id: null, tick1: 'UNKNOWN', tick2: 'OTHER', type: 'buy'
        });
        data.trade = null;
        const [none] = await makeDb(data).getMarketStats(config());
        expect(none.last_trade).to.equal(null);
    });
});

describe('getMarketStats bounded SQL', function(){
    beforeEach(function(){
        readiness = { ready: { market: true, order: true }, counting: [] };
    });

    it('never restores a whole-table markets or order_matches read', async function(){
        const db = makeDb(largeFixture());
        await db.getMarketStats(config());
        for(const call of calls(db)){
            if(/FROM markets(?:\s|$)/.test(call.text)){
                const bounded = /ORDER BY id DESC LIMIT 5/.test(call.text) || /WHERE m\.id IN/.test(call.text);
                expect(bounded, call.text).to.equal(true);
            }
            if(call.text.includes('FROM order_matches m')){
                expect(call.text).to.include("WHERE s.status='valid'");
                expect(call.text).to.include('ORDER BY m.action_index DESC LIMIT 1');
            }
        }
    });
});

describe('getMarketStats SQL against indexer DDL', function(){
    const ddlDir = path.join(__dirname, '..', '..', '..', '..', '..', '..',
        'xchain-indexer', 'src', 'sql');
    const tables = ['markets', 'stats_market', 'stats_counts', 'index_tickers', 'index_coins',
        'order_matches', 'index_statuses', 'actions', 'blocks'];
    let columns;

    before(function(){
        for(const table of tables){
            const verdict = siblingCheckout(__dirname, path.join(ddlDir, table + '.sql'));
            if(!verdict.usable) return skipOrFail(this, verdict, 'the market-stats SQL schema guard');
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
        const db = makeDb(largeFixture());
        await db.getMarketStats(config());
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
