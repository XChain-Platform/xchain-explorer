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
 * The /lists route reads the newest valid metadata for a whole page in one
 * grouped join, preserving the correlated query's rows and fixed statement
 * count as the page grows.
 *
 *********************************************************************/

'use strict';

const assert = require('assert');
const proxyquire = require('proxyquire');
const { DatabaseSync } = require('node:sqlite');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { mockReq, mockRes } = require('../../../../fixtures/mock-query-args.js');
const { runOnSqlite } = require('../../../../helpers/indexer_ddl_sqlite.js');

const DERIVED_START = 'LEFT JOIN (\n                    SELECT lm2.list_action_index';
const DERIVED_END = 'LEFT JOIN list_metas lm ON (lm.action_index=latest_lm.action_index)';

const mockApp = { use: () => {}, enable: () => {}, get: () => {}, post: () => {} };
const expressMock = () => mockApp;
expressMock.static = () => {};
expressMock.json = () => {};

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', {
        mariadb: { createPool: () => ({}) }
    })
});
const XChainExplorer = proxyquire('../../../../../src/XChainExplorer.js', {
    express: expressMock,
    './db/index.js': Database
});

function insert(sqlite, table, row){
    const columns = Object.keys(row);
    const sql = 'INSERT INTO ' + table + ' (' + columns.join(', ') + ') VALUES (' + columns.map(() => '?').join(', ') + ')';
    sqlite.prepare(sql).run(...columns.map(column => row[column]));
}

function openFixture(){
    const sqlite = new DatabaseSync(':memory:');
    sqlite.exec(`
        CREATE TABLE lists (action_index INTEGER, type TEXT, edit TEXT, list_action_index INTEGER,
            memo_id INTEGER, status_id INTEGER);
        CREATE TABLE list_metas (action_index INTEGER, list_action_index INTEGER, name TEXT,
            description TEXT, memo_id INTEGER, status_id INTEGER);
        CREATE TABLE actions (action_index INTEGER, block_index INTEGER, tx_index INTEGER,
            tx_vout INTEGER, action_id INTEGER, action_format INTEGER, source_id INTEGER);
        CREATE TABLE transactions (tx_index INTEGER, block_index INTEGER, tx_hash_id INTEGER,
            source_id INTEGER, fee INTEGER, data TEXT);
        CREATE TABLE blocks (id INTEGER, block_index INTEGER, block_time INTEGER);
        CREATE TABLE index_actions (id INTEGER, action TEXT);
        CREATE TABLE index_transactions (id INTEGER, hash TEXT);
        CREATE TABLE index_addresses (id INTEGER, address TEXT, block_index INTEGER);
        CREATE TABLE index_memos (id INTEGER, memo TEXT);
        CREATE TABLE index_statuses (id INTEGER, status TEXT);`);
    return sqlite;
}

function seedLists(sqlite, rowCount){
    insert(sqlite, 'index_statuses', { id: 1, status: 'valid' });
    insert(sqlite, 'index_statuses', { id: 2, status: 'invalid' });
    insert(sqlite, 'index_actions', { id: 1, action: 'LIST' });
    insert(sqlite, 'index_addresses', { id: 1, address: 'list-owner' });
    insert(sqlite, 'blocks', { id: 1, block_index: 20, block_time: 1700000000 });
    for(let index = 1; index <= rowCount; index++){
        insert(sqlite, 'index_transactions', { id: index, hash: 'tx-' + index });
        insert(sqlite, 'transactions', { tx_index: index, block_index: 20, tx_hash_id: index, source_id: 1 });
        insert(sqlite, 'actions', { action_index: index, block_index: 20, tx_index: index,
            action_id: 1, action_format: 1, source_id: 1 });
        insert(sqlite, 'lists', { action_index: index, type: '2', edit: null,
            list_action_index: null, status_id: 1 });
        insert(sqlite, 'list_metas', { action_index: 1000 + index, list_action_index: index,
            name: 'old-' + index, description: 'old description ' + index, status_id: 1 });
        insert(sqlite, 'list_metas', { action_index: 2000 + index, list_action_index: index,
            name: 'new-' + index, description: 'new description ' + index, status_id: 1 });
        insert(sqlite, 'list_metas', { action_index: 3000 + index, list_action_index: index,
            name: 'invalid-' + index, description: 'invalid description ' + index, status_id: 2 });
    }
}

function legacyListQuery(query){
    const start = query.indexOf(DERIVED_START);
    const end = query.indexOf(DERIVED_END, start);
    assert.notStrictEqual(start, -1, 'list query has the grouped metadata read');
    assert.notStrictEqual(end, -1, 'list query joins the grouped result once');
    const correlated = `LEFT JOIN list_metas lm ON (lm.action_index=(
                    SELECT MAX(lm2.action_index)
                    FROM list_metas lm2
                        INNER JOIN index_statuses lms2 ON (lms2.id=lm2.status_id)
                    WHERE lm2.list_action_index=COALESCE(m.list_action_index, m.action_index)
                        AND lms2.status='valid'
                ))`;
    return query.slice(0, start) + correlated + query.slice(end + DERIVED_END.length);
}

async function requestLists(rowCount){
    const sqlite = openFixture();
    seedLists(sqlite, rowCount);
    const explorer = new XChainExplorer(mockApp, createConfigInfoStub());
    const statements = [];
    let parity = null;
    explorer.db.pools = { BTC: { pool: {} } };
    explorer.db.resultCacheGeneration = async () => 'fixture-tip';
    explorer.db.getCoinFreshness = async () => ({ stale: false, tip_block: 20, tip_age_seconds: 0 });
    explorer.db.staleFailClosed = () => false;
    explorer.db.doQuery = async (_config, query, args) => {
        const sql = String(query);
        statements.push(sql);
        if(sql.includes('information_schema.TABLES')) return [{ TABLE_NAME: 'list_metas' }];
        const rows = runOnSqlite(sqlite, query, args);
        if(sql.includes('FROM lists m') && !/count\(\*\)/i.test(sql)){
            const legacyRows = runOnSqlite(sqlite, legacyListQuery(sql), args);
            parity = { rows, legacyRows };
        }
        return rows;
    };
    const response = mockRes();
    await explorer.processRequest(mockReq('/BTC/api/lists'), response);
    return { body: JSON.parse(response._body), code: response._status, parity, statements };
}

describe('GET /{COIN}/api/lists grouped metadata read', function(){
    it('keeps rows identical and statements flat at 5 and 50 rows', async function(){
        const five = await requestLists(5);
        const fifty = await requestLists(50);
        for(const result of [five, fifty]){
            assert.strictEqual(result.code, 200);
            assert.strictEqual(result.statements.length, 3);
            assert.strictEqual(JSON.stringify(result.parity.rows), JSON.stringify(result.parity.legacyRows));
            const rowSql = result.statements.find(sql => sql.includes('FROM lists m') && !/count\(\*\)/i.test(sql));
            assert.match(rowSql, /GROUP BY lm2\.list_action_index/);
            assert.doesNotMatch(rowSql, /WHERE lm2\.list_action_index=COALESCE\(m\./);
        }
        assert.strictEqual(five.body.data.length, 5);
        assert.strictEqual(fifty.body.data.length, 50);
        assert.strictEqual(five.body.data[0].name, 'new-5');
        assert.strictEqual(fifty.body.data[0].name, 'new-50');
        assert.strictEqual(fifty.statements.length, five.statements.length);
    });
});
