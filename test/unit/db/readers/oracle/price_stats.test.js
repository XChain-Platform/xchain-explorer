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
 * Price summary statement plan, response shape and cache contract.
 ********************************************************************/

'use strict';

const fs         = require('fs');
const path       = require('path');
const proxyquire = require('proxyquire');
const { expect } = require('chai');
const Utility    = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { siblingCheckout, skipOrFail } = require('../../../../helpers/sibling_checkout.js');
const priceStatsMethods = require('../../../../../src/db/readers/staking_governance/price_stats.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

const config = { coin: 'TDOGE', data: { method: 'getPriceStats' } };
const INDEXER_SQL_DIR = path.join(__dirname, '..', '..', '..', '..', '..', '..',
    'xchain-indexer', 'src', 'sql');
const ORACLE_DDL = path.join(__dirname, '..', '..', '..', '..', '..',
    'src', 'sql', 'hub-mirror', 'oracle_prices.sql');

function normalizeSql(sql){
    return String(sql).replace(/`[^`]+`\.oracle_prices/g, 'T').replace(/\s+/g, ' ').trim();
}

function feedRows(count){
    return Array.from({ length: Math.min(count, 12) }, (_, offset) => {
        const n = count - offset;
        return {
            id: BigInt(n), source_address: 'publisher-' + (n % 3), source_chain: 'DOGE',
            coin: 'DOGE', tick: 'TOKEN' + n, fiat: 'USD', value: n === count ? '1e-1' : String(n),
            updates: BigInt(n + 1), block_time: BigInt(1795000000 + n),
            effective_at: BigInt(1795086400 + n)
        };
    });
}

function makeDb({ batches = 2, feedCount = 3, updates = 6, mirror = true } = {}){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo) });
    if(mirror) db.checkpointDb = { TDOGE: { name: 'hub_checkpoint' } };
    db.calls = [];
    db.doQuery = async (cfg, sql, args) => {
        const text = String(sql);
        db.calls.push({ sql: text, args: args || [] });
        if(text.includes('FROM prices p')) return [{
            batches: BigInt(batches), batch_first_round: 14394n,
            batch_last_round: 14399n, block_index: 68139589n, block_time: 1796515136n
        }];
        if(text.includes('GROUP BY o.source_address')) return feedRows(feedCount);
        if(text.includes('COUNT(DISTINCT o.source_address')) return [{
            updates: BigInt(updates), feeds: BigInt(feedCount), publishers: 3n
        }];
        throw new Error('unexpected statement: ' + normalizeSql(text));
    };
    return db;
}

async function readStats(db){
    return await priceStatsMethods.getPriceStats.call(db, config);
}

function ddlColumns(file, table){
    const ddl = fs.readFileSync(file, 'utf8');
    const match = ddl.match(new RegExp('CREATE TABLE\\s+' + table + '\\s*\\(([\\s\\S]*?)\\)\\s*ENGINE', 'i'));
    expect(match, 'CREATE TABLE ' + table).to.not.equal(null);
    return new Set(match[1].split('\n').map(line => line.trim())
        .map(line => (line.match(/^`?([a-z_][a-z0-9_]*)`?\s+/i) || [])[1]).filter(Boolean));
}

function assertAliasColumns(sql, aliases, schemas){
    for(const match of String(sql).matchAll(/\b([a-z][a-z0-9_]*)\.([a-z_][a-z0-9_]*)\b/gi)){
        const table = aliases[match[1]];
        if(table) expect(schemas[table].has(match[2]), match[0] + ' in ' + table).to.equal(true);
    }
}

describe('price stats reader', function(){
    afterEach(function(){
        delete process.env.EXPLORER_PRICE_STATS_CACHE_MS;
    });

    it('is composed onto Database.prototype', function(){
        expect(Database.prototype.getPriceStats).to.equal(priceStatsMethods.getPriceStats);
    });

    it('keeps one three-statement bulk plan at small and large sizes', async function(){
        const small = makeDb({ batches: 2, feedCount: 3, updates: 6 });
        const large = makeDb({ batches: 900, feedCount: 40, updates: 400 });
        const [, largeBody] = await Promise.all([readStats(small), readStats(large)]);
        expect(small.calls).to.have.length(3);
        expect(large.calls).to.have.length(3);
        expect(small.calls.map(call => normalizeSql(call.sql)))
            .to.deep.equal(large.calls.map(call => normalizeSql(call.sql)));
        expect(new Set(small.calls.map(call => normalizeSql(call.sql))).size).to.equal(3);
        expect(new Set(large.calls.map(call => normalizeSql(call.sql))).size).to.equal(3);
        expect(largeBody[0].feeds).to.have.length(12);
        for(const call of small.calls.concat(large.calls)){
            expect(call.args).to.deep.equal([]);
            expect(call.sql).not.to.match(/(?:tick|address|id)\s*=\s*\?/i);
        }
    });

    it('returns the exact key order with integer and decimal coercions', async function(){
        const [body] = await readStats(makeDb());
        expect(Object.keys(body)).to.deep.equal([
            'coin', 'batches', 'oracle_available', 'feeds_total', 'publishers', 'updates', 'feeds'
        ]);
        expect(body.batches).to.deep.equal({ total: 2, newest: {
            first_round: 14394, last_round: 14399, block: 68139589, time: 1796515136
        } });
        expect(body.oracle_available).to.equal(true);
        expect(body.feeds_total).to.equal(3);
        expect(body.publishers).to.equal(3);
        expect(body.updates).to.equal(6);
        expect(Object.keys(body.feeds[0])).to.deep.equal([
            'tick', 'fiat', 'coin', 'source_chain', 'source_address',
            'value', 'updates', 'block_time', 'effective_at'
        ]);
        expect(body.feeds[0].value).to.equal('0.1');
        expect(body.feeds[0].updates).to.equal(4);
        expect(body.feeds[0].block_time).to.equal(1795000003);
    });
});

describe('price stats reader cache and boundaries', function(){
    afterEach(function(){
        delete process.env.EXPLORER_PRICE_STATS_CACHE_MS;
    });

    it('serves the second call from cache and reloads after a reorg', async function(){
        const db = makeDb();
        await readStats(db);
        await readStats(db);
        expect(db.calls).to.have.length(3);
        db._reorgGen.TDOGE = (db._reorgGen.TDOGE || 0) + 1;
        await readStats(db);
        expect(db.calls).to.have.length(6);
    });

    it('shares one load between simultaneous cold calls', async function(){
        const db = makeDb();
        const [left, right] = await Promise.all([readStats(db), readStats(db)]);
        expect(db.calls).to.have.length(3);
        expect(left).to.deep.equal(right);
    });

    it('keeps reading oracle totals when the chain has no batches', async function(){
        const db = makeDb({ batches: 0 });
        const [body] = await readStats(db);
        expect(body.batches).to.deep.equal({ total: 0, newest: null });
        expect(db.calls).to.have.length(3);
    });
});

describe('price stats reader availability and schema', function(){
    afterEach(function(){
        delete process.env.EXPLORER_PRICE_STATS_CACHE_MS;
    });

    it('answers unavailable feed fields after only the batch statement', async function(){
        const db = makeDb({ mirror: false });
        const [body] = await readStats(db);
        expect(body).to.deep.equal({
            coin: 'TDOGE',
            batches: { total: 2, newest: {
                first_round: 14394, last_round: 14399, block: 68139589, time: 1796515136
            } },
            oracle_available: false,
            feeds_total: null,
            publishers: null,
            updates: null,
            feeds: null
        });
        expect(db.calls).to.have.length(1);
    });

    it('names only columns present in the real table definitions', async function(){
        const verdict = siblingCheckout(__dirname, path.join(INDEXER_SQL_DIR, 'prices.sql'));
        if(!verdict.usable) return skipOrFail(this, verdict, 'the price stats DDL guard');
        const db = makeDb();
        await readStats(db);
        const schemas = {
            prices: ddlColumns(path.join(INDEXER_SQL_DIR, 'prices.sql'), 'prices'),
            actions: ddlColumns(path.join(INDEXER_SQL_DIR, 'actions.sql'), 'actions'),
            blocks: ddlColumns(path.join(INDEXER_SQL_DIR, 'blocks.sql'), 'blocks'),
            oracle_prices: ddlColumns(ORACLE_DDL, 'oracle_prices')
        };
        assertAliasColumns(db.calls[0].sql,
            { p: 'prices', m: 'prices', a: 'actions', b: 'blocks' }, schemas);
        assertAliasColumns(db.calls[1].sql, { o: 'oracle_prices', m: 'oracle_prices' }, schemas);
        assertAliasColumns(db.calls[2].sql, { o: 'oracle_prices' }, schemas);
    });
});
