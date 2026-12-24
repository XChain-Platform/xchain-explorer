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
 **********************************************************************
 * Route-table-wide statement-count coverage for list and page readers.
 */

'use strict';

const assert = require('assert');
const proxyquire = require('proxyquire');
const Utility = require('../../../../src/lib/utility.js');
const { api } = require('../../../../src/explorer/routes/api_methods.js');
const { createConfigInfoStub } = require('../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../fixtures/mock-query-args.js');

const Database = proxyquire('../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../src/db/connection.js', {
        mariadb: { createPool: () => ({}) }
    })
});

// Readers with stronger purpose-built statement-count fixtures are linked here.
// Every remaining public route method belongs to the generic two-size guard below.
const FOCUSED = Object.freeze({
    getAddress: ['test/unit/db/readers/entities/address_route_parallelism.test.js', 4],
    getAddressCounts: ['test/unit/db/readers/tab_counts.test.js', 7],
    getAddressStaking: ['test/unit/db/readers/staking_governance/staking_detail_parallel_reads.test.js', 11],
    getOrderbook: ['test/unit/db/readers/api_route_statement_count.test.js', 5],
    getToken: ['test/unit/db/readers/entities/token_surface_concurrency.test.js', 6],
    getTokenCounts: ['test/unit/db/readers/tab_counts.test.js', 2],
    getValidator: ['test/unit/db/readers/staking_governance/staking_detail_parallel_reads.test.js', 19]
});

const EXEMPT = new Set();

const methods = [...new Set(Object.values(api).map(info => info[0]))];
const genericMethods = methods.filter(method => !FOCUSED[method] && !EXEMPT.has(method));

function row(offset){
    const index = offset + 1;
    return {
        id: index,
        action_index: index,
        parent_batch_action_index: null,
        block_index: 1000 - offset,
        block_time: 1700000000 - offset,
        timestamp: 1700000000 - offset,
        tx_index: index,
        tx_hash: 'tx-' + index,
        action: 'SEND',
        address: 'address-' + index,
        source: 'source-' + index,
        destination: 'destination-' + index,
        tick: 'TOK',
        tick1: 'TOK',
        tick2: 'BTC',
        status: 'valid',
        signing_pubkey: '02' + String(index).padStart(64, '0'),
        amount: '1',
        supply: '100',
        coin_price: '1',
        give_remaining: '1',
        get_remaining: '1',
        give_amount: '1',
        get_amount: '1',
        give_price: '1',
        get_price: '1',
        give_tick: 'TOK',
        get_tick: 'BTC',
        give_coin: null,
        get_coin: null,
        meta_json: '{}',
        param_name: 'public',
        param_value: 'value',
        total: index,
        count: index
    };
}

function configFor(method, size){
    const numericSearch = method === 'getBlock' || method === 'getCheckpoint';
    const chunkGroup = method === 'getDeployChunkGroup';
    return makeConfig({
        coin: method === 'getRollcalls' ? 'DOGE' : 'BTC',
        type: 'api',
        data: {
            method,
            search: numericSearch ? '1' : (chunkGroup ? 'address-1' : null),
            type: null,
            path: '/BTC/api/guard',
            query: chunkGroup ? { limit: size, code_hash: 'a'.repeat(64) } : { limit: size }
        }
    });
}

function makeDb(size){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo) });
    const rows = Array.from({ length: size }, (_, offset) => row(offset));
    let statements = 0;
    db.pools = { BTC: { config: { database: 'fixture_indexer' }, pool: {} } };
    db.pools.DOGE = { config: { database: 'fixture_indexer' }, pool: {} };
    db.checkpointDb = {
        BTC: { name: 'fixture_hub', chain: 'BTC', network: 'mainnet' },
        DOGE: { name: 'fixture_hub', chain: 'DOGE', network: 'mainnet' }
    };
    db.getCanonicalTick = async (_config, value) => value;
    db.resultCacheGeneration = async () => 'route-guard-' + size;
    db.doQuery = async (_config, statement) => {
        statements++;
        const sql = String(statement);
        if(/information_schema/i.test(sql)) return [];
        if(/count\s*\(/i.test(sql)) return [{ count: size, total: size }];
        if(/\b(?:MAX|MIN)\s*\(/i.test(sql)) return [{ max: size, min: 1, tip: size }];
        if(/FROM\s+order_edits\s+o/i.test(sql) || /FROM\s+order_matches\s+m/i.test(sql)) return [];
        if(/FROM\s+orders\s+o1/i.test(sql) || /FROM\s+orders\s+o\b/i.test(sql))
            return rows.map(entry => ({ ...entry }));
        return rows.map(entry => ({ ...entry }));
    };
    return { db, statements: () => statements };
}

async function measure(method, size){
    const fixture = makeDb(size);
    await fixture.db.getData(configFor(method, size));
    return fixture.statements();
}

async function measureOrderbook(size){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo) });
    const rows = Array.from({ length: size }, (_, offset) => row(offset));
    let statements = 0;
    db.doQuery = async (_config, statement) => {
        statements++;
        const sql = String(statement);
        if(/FROM\s+order_edits\s+o/i.test(sql) || /FROM\s+order_matches\s+m/i.test(sql)) return [];
        return rows.map(entry => ({ ...entry }));
    };
    const [book] = await db.getOrderbook({
        coin: 'BTC',
        data: {
            search: 'TOK',
            search2: 'BTC',
            sql: { where: { data: '1=1' } }
        }
    });
    assert.strictEqual(book.market, 'TOK/BTC');
    return statements;
}

describe('public API route statement counts', function () {
    it('inventories every route method exactly once', function () {
        const covered = new Set([...genericMethods, ...Object.keys(FOCUSED), ...EXEMPT]);
        assert.deepStrictEqual([...covered].sort(), methods.slice().sort());
    });

    it('getOrderbook keeps one page read plus four bulk order reads at 5 and 50 rows', async function () {
        assert.deepStrictEqual([await measureOrderbook(5), await measureOrderbook(50)], [5, 5]);
    });

    for(const method of genericMethods){
        it(method + ' keeps its database statement count constant at 5 and 50 rows', async function () {
            const counts = [await measure(method, 5), await measure(method, 50)];
            assert.strictEqual(counts[1], counts[0], method + ' grew: ' + counts.join(' -> '));
        });
    }
});

module.exports = { EXEMPT, FOCUSED, genericMethods, measure, measureOrderbook, methods };

