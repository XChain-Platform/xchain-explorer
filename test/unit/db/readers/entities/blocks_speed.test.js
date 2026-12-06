/*********************************************************************
 *
 * Copyright (c) 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 *********************************************************************/

'use strict';

const assert     = require('assert');
const proxyquire = require('proxyquire');
const Utility    = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig }           = require('../../../../fixtures/mock-query-args.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

function blocksConfig(limit){
    return makeConfig({ coin: 'BTC', data: { method: 'getBlocks', sql: {
        order: 'DESC', limit,
        where: { data: 'b1.block_index IS NOT NULL', offset: '', offsetArgs: [] }
    } } });
}

function makeDb(size){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo) });
    const page = Array.from({ length: size }, (_, i) => ({
        block_index: 900 - i,
        block_time: 10000 - i
    }));
    db.actionTables = ['sends', 'files'];
    db.pools = { BTC: { config: { database: 'xchain_btc' }, pool: {} } };
    db.statementCount = 0;
    db.countStatements = 0;
    db.totalForQuery = () => size;
    db.activeStatements = 0;
    db.maxActiveStatements = 0;

    const query = async (config, sql, args) => {
        const text = String(sql);
        if(/MAX\(block_index\) AS tip/.test(text)) return [{ tip: 1000 }];
        if(/count\(\*\) as total/.test(text)){
            db.countStatements++;
            return [{ total: db.totalForQuery(text, args) }];
        }
        if(/ORDER BY block_index/.test(text)) return page;
        if(/list_metas/.test(text) || /FROM\s+file_parts/.test(text)) return [];
        if(/UNION ALL/.test(text))
            return [...new Set(args)].map(block_index => ({ block_index, action: 'sends', count: 1 }));
        throw new Error('Unexpected blocks query: ' + text);
    };
    db.doQuery = async (...args) => {
        db.statementCount++;
        db.activeStatements++;
        db.maxActiveStatements = Math.max(db.maxActiveStatements, db.activeStatements);
        await new Promise(resolve => setImmediate(resolve));
        try {
            return await query(...args);
        } finally {
            db.activeStatements--;
        }
    };
    return db;
}

describe('blocks route bounded statement plan', function(){
    it('keeps cold statements flat at 5 and 50 rows and reuses the tip total', async function(){
        const coldCounts = [];
        for(const size of [5, 50]){
            const db = makeDb(size);
            const [blocks, second, total] = await db.getBlocks(blocksConfig(size));
            assert.strictEqual(blocks.length, size);
            assert.strictEqual(second, null);
            assert.strictEqual(total, size);
            assert.deepStrictEqual(blocks[0], {
                block_index: 900,
                timestamp: 10000,
                actions: { sends: 1 }
            });
            assert.ok(db.maxActiveStatements >= 3, 'independent block reads remained serial');
            coldCounts.push(db.statementCount);

            await db.getBlocks(blocksConfig(size));
            assert.strictEqual(db.countStatements, 1, 'unchanged tip repeated the blocks COUNT');
        }
        assert.deepStrictEqual(coldCounts, [6, 6]);
    });

    it('scopes cached totals to the count SQL filter', async function(){
        const db = makeDb(5);
        db.totalForQuery = sql => sql.includes('block_index > 800') ? 11 : 22;
        const higher = blocksConfig(5);
        const lower  = blocksConfig(5);
        higher.data.sql.where.data = 'b1.block_index > 800';
        lower.data.sql.where.data  = 'b1.block_index > 700';

        const first  = await db.getBlocks(higher);
        const second = await db.getBlocks(lower);

        assert.strictEqual(first[2], 11);
        assert.strictEqual(second[2], 22);
        assert.strictEqual(db.countStatements, 2, 'distinct WHERE clauses shared a cached total');
    });

    it('handles an early cold count rejection and still surfaces an awaited miss', async function(){
        const db = makeDb(5);
        await db.getBlocks(blocksConfig(5));

        const countError = new Error('cold count failed');
        const baseDoQuery = db.doQuery.bind(db);
        let releaseTip;
        db.doQuery = async (config, sql, args) => {
            const text = String(sql);
            if(/count\(\*\) as total/.test(text)) throw countError;
            if(/MAX\(block_index\) AS tip/.test(text))
                await new Promise(resolve => { releaseTip = resolve; });
            return baseDoQuery(config, sql, args);
        };
        db._tipMemo.BTC = undefined;

        const unhandled = [];
        const onUnhandled = reason => unhandled.push(reason);
        process.on('unhandledRejection', onUnhandled);
        try {
            const request = db.getBlocks(blocksConfig(5));
            await new Promise(resolve => setImmediate(resolve));
            assert.strictEqual(typeof releaseTip, 'function');
            releaseTip();
            const result = await request;
            await new Promise(resolve => setImmediate(resolve));
            assert.strictEqual(result[2], 5);
            assert.deepStrictEqual(unhandled, []);
        } finally {
            process.removeListener('unhandledRejection', onUnhandled);
            if(releaseTip) releaseTip();
        }

        const missDb = makeDb(5);
        const missBaseDoQuery = missDb.doQuery.bind(missDb);
        missDb.doQuery = async (config, sql, args) => {
            if(/count\(\*\) as total/.test(String(sql))) throw countError;
            return missBaseDoQuery(config, sql, args);
        };
        await assert.rejects(missDb.getBlocks(blocksConfig(5)), error => error === countError);
    });
});
