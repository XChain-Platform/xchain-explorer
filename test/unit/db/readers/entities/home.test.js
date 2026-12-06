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
 *
 * The home aggregate is assembled from the same readers as the standalone
 * routes. Its actions leg returns both the rows and their shared count.
 *
 *********************************************************************/

'use strict';

const assert = require('assert');
const proxyquire = require('proxyquire');
const Utility = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', {
        mariadb: { createPool: () => ({}) }
    })
});

function requestConfig(method, limit){
    return makeConfig({
        coin: 'BTC',
        type: 'api',
        data: { method, query: { limit } }
    });
}

function fixtureRows(size){
    return Array.from({ length: size }, (_, offset) => ({
        action_index: size - offset,
        action: 'SEND',
        block_index: 1000 - offset,
        timestamp: 2000 - offset,
        tx_hash: 'tx-' + offset,
        tx_index: offset,
        parent_batch_action_index: null
    }));
}

function queryResult(sql, rows){
    if(/count\(\*\) as total\s+FROM\s+blocks/i.test(sql))
        return [{ total: rows.length }];
    if(/SELECT\s+block_index,\s+block_time\s+FROM\s+blocks/i.test(sql))
        return rows.map(row => ({ block_index: row.block_index, block_time: row.timestamp }));
    if(/count\(\*\) as count\s+FROM\s+actions a1/i.test(sql))
        return [{ count: rows.length }];
    if(/SELECT STRAIGHT_JOIN\s+a1\.action_index as action_index/i.test(sql))
        return rows.map(row => ({ action_index: row.action_index }));
    if(/SELECT\s+a1\.action_index,\s+a2\.action/i.test(sql))
        return rows;
    if(/SELECT\s+count\(\*\) as total\s+FROM\s+actions m/i.test(sql))
        return [{ total: rows.length }];
    if(/SELECT\s+m\.action_index,/i.test(sql))
        return rows.map(row => ({ ...row, source: 'source-' + row.action_index }));
    return [];
}

function makeDb(size){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo) });
    const rows = fixtureRows(size);
    db.actionTables = ['sends'];
    db.calls = [];
    db.activeStatements = 0;
    db.peakStatements = 0;
    db.serialDepth = 0;
    db.waveWaiters = [];
    db.waveScheduled = false;
    db.resultCacheGeneration = async () => 'fixture-tip';
    db.getNetwork = async function(config){
        await Promise.all([1, 2, 3].map(slot => this.doQuery(config, 'SELECT network_fixture_' + slot)));
        return [{
            coin: { tick: 'BTC' },
            network: { block: 1000 },
            totals: { sends: size }
        }];
    };
    db.getActionSummaryData = async function(config, history, options = {}){
        const concurrency = Number(options.concurrency) || 8;
        await Promise.all(Array.from({ length: concurrency }, (_, slot) =>
            this.doQuery(config, 'SELECT summary_fixture_' + slot)));
        return history.map(row => ({
            ...row,
            details: { source: 'source-' + row.action_index },
            status: 'valid',
            status_reason: null
        }));
    };
    db.doQuery = async (_config, statement) => {
        const sql = String(statement);
        db.calls.push(sql);
        db.activeStatements++;
        db.peakStatements = Math.max(db.peakStatements, db.activeStatements);
        await new Promise(resolve => {
            db.waveWaiters.push(resolve);
            if(db.waveScheduled) return;
            db.waveScheduled = true;
            setImmediate(() => {
                db.waveScheduled = false;
                db.serialDepth++;
                const waiters = db.waveWaiters.splice(0);
                for(const waiter of waiters) waiter();
            });
        });
        try {
            return queryResult(sql, rows);
        } finally {
            db.activeStatements--;
        }
    };
    return db;
}

async function standaloneBody(db, limit){
    const [network] = await db.getData(requestConfig('getNetwork', limit));
    const [blocks, blocksTotal] = await db.getData(requestConfig('getBlocks', limit));
    const [history, historyTotal] = await db.getData(requestConfig('getHistory', limit));
    const [actions, actionsTotal] = await db.getData(requestConfig('getActions', limit));
    return {
        network,
        blocks: { data: blocks, total: blocksTotal },
        history: { data: history, total: historyTotal },
        actions: { data: actions, total: actionsTotal },
        actionsTotal
    };
}

describe('Database#getHome', function(){
    it('shares totals and price caches across successive request readers', async function(){
        const fullConfig = {
            COIN_NETWORKS: { BTC: 'Bitcoin' },
            BTC: { chain: { name: 'Bitcoin', tick: 'BTC' } }
        };
        const configInfo = {
            env: {
                EXPLORER_TOTALS_CACHE_MS: '60000',
                HUB_URL: 'http://hub.test',
                PRICE_CACHE_MS: '60000'
            },
            getConfig: async () => fullConfig,
            onConfigChanged: () => {}
        };
        const db = new Database({ configInfo, util: new Utility(configInfo) });
        db.pools = { BTC: { config: { database: 'fixture_indexer' } } };
        db.actionTables = [];
        let countStatements = 0;
        let priceFetches = 0;
        db.doQuery = async (_config, sql) => {
            if(/information_schema\.TABLES/i.test(sql)) return [];
            if(/count\s*\(/i.test(sql)){
                countStatements++;
                return [{ action: 'full_node_verifications', count: 7 }];
            }
            throw new Error('unexpected totals statement: ' + sql);
        };
        db.getData = async function(config){
            if(config.data.method === 'getNetwork'){
                const [totals, price] = await Promise.all([
                    this.getActionTotals(config),
                    this.getCoinPriceUsd(config)
                ]);
                return [{ totals, price }];
            }
            return [[], 0];
        };

        const originalFetch = global.fetch;
        global.fetch = async () => {
            priceFetches++;
            return {
                ok: true,
                json: async () => ({ result: { price: '65000.00000000' } })
            };
        };
        try {
            await db.getHome(requestConfig('getHome', 5));
            assert.strictEqual(countStatements, 1);
            assert.strictEqual(priceFetches, 1);
            await db.getHome(requestConfig('getHome', 5));
            assert.strictEqual(countStatements, 1);
            assert.strictEqual(priceFetches, 1);
        } finally {
            global.fetch = originalFetch;
        }
    });

    it('matches the standalone route readers for one fixture', async function(){
        const aggregateDb = makeDb(5);
        const [aggregate] = await aggregateDb.getData(requestConfig('getHome', 5));
        const standalone = await standaloneBody(makeDb(5), 5);

        assert.deepStrictEqual(aggregate, standalone);
    });

    it('keeps peak connections and serial depth bounded at 10 and 50 rows', async function(){
        const statementCounts = [];
        const measurements = [];
        for(const size of [10, 50]){
            const db = makeDb(size);
            const [body] = await db.getData(requestConfig('getHome', size));
            assert.strictEqual(body.blocks.data.length, size);
            assert.strictEqual(body.history.data.length, size);
            assert.strictEqual(body.actions.data.length, size);
            assert.ok(db.peakStatements <= 6, `peak statements ${db.peakStatements} exceeded 6`);
            assert.ok(db.serialDepth <= 21, `serial depth ${db.serialDepth} exceeded old page depth 21`);
            statementCounts.push(db.calls.length);
            measurements.push({ peak: db.peakStatements, depth: db.serialDepth });
        }
        assert.strictEqual(statementCounts[0], statementCounts[1]);
        assert.deepStrictEqual(measurements, [{ peak: 6, depth: 4 }, { peak: 6, depth: 4 }]);
    });
});
