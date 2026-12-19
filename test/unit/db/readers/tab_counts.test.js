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
 * Tab-count aggregates compared with the list totals they replace, using
 * a focused SQLite fixture with the same joins and filter columns.
 */

'use strict';

const proxyquire = require('proxyquire');
const sinon = require('sinon');
const { expect } = require('chai');
const { DatabaseSync } = require('node:sqlite');
const Utility = require('../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../fixtures/mock-query-args.js');
const { runOnSqlite } = require('../../../helpers/indexer_ddl_sqlite.js');
const { listQueryArgs } = require('../../../../src/db/query_sql/data_rows.js');
const { pruneCountJoins } = require('../../../../src/db/query_sql/count_joins.js');
const { TIP_TOTAL_METHODS } = require('../../../../src/db/query_sql/data_totals.js');
const { resolveActionSource, laneStatement } = require('../../../../src/db/query_sql/where_source_lanes.js');

const Database = proxyquire('../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

const TABLES = [
    'actions', 'balances', 'blocks', 'contract_executions', 'credits', 'debits',
    'escrows', 'fees', 'index_actions', 'index_addresses', 'index_memos',
    'index_statuses', 'index_tickers', 'index_transactions', 'issues',
    'mappings_actions', 'mints', 'sends', 'tokens', 'transactions'
];
const ADDRESS = 'address-A';
const TICK = 'TOK';
const SCHEMA = `
    CREATE TABLE actions (action_index INTEGER, block_index INTEGER, tx_index INTEGER, action_id INTEGER, source_id INTEGER);
    CREATE TABLE balances (id INTEGER PRIMARY KEY, address_id INTEGER, tick_id INTEGER, amount TEXT);
    CREATE TABLE blocks (block_index INTEGER, block_time INTEGER);
    CREATE TABLE contract_executions (action_index INTEGER, contract_index INTEGER, caller_id INTEGER, gas_used INTEGER, gas_limit INTEGER, status_id INTEGER, block_index INTEGER);
    CREATE TABLE credits (action_index INTEGER, address_id INTEGER, tick_id INTEGER, amount TEXT);
    CREATE TABLE debits (action_index INTEGER, address_id INTEGER, tick_id INTEGER, amount TEXT);
    CREATE TABLE escrows (action_index INTEGER, address_id INTEGER, tick_id INTEGER, amount TEXT);
    CREATE TABLE fees (action_index INTEGER, tick_id INTEGER, amount TEXT, method INTEGER,
        destination_id INTEGER, gas_cost INTEGER, gas_price TEXT, xchain_amount TEXT,
        payment_mode INTEGER, native_coin_amount TEXT, native_coin TEXT, oracle_round INTEGER,
        fee_preference INTEGER, status_id INTEGER, fee_version INTEGER);
    CREATE TABLE index_actions (id INTEGER, action TEXT);
    CREATE TABLE index_addresses (id INTEGER, address TEXT);
    CREATE TABLE index_memos (id INTEGER, memo TEXT);
    CREATE TABLE index_statuses (id INTEGER, status TEXT);
    CREATE TABLE index_tickers (id INTEGER, tick TEXT);
    CREATE TABLE index_transactions (id INTEGER, hash TEXT);
    CREATE TABLE issues (action_index INTEGER, tick_id INTEGER);
    CREATE TABLE mappings_actions (action_index INTEGER, type_id INTEGER, id INTEGER);
    CREATE TABLE mints (action_index INTEGER, tick_id INTEGER, amount TEXT, destination_id INTEGER, memo_id INTEGER, status_id INTEGER);
    CREATE TABLE sends (action_index INTEGER, tick_id INTEGER, destination_id INTEGER, amount TEXT, memo_id INTEGER, status_id INTEGER, leg_ordinal INTEGER);
    CREATE TABLE tokens (id INTEGER, tick_id INTEGER, action_index INTEGER, supply TEXT, decimals INTEGER, coin_price TEXT);
    CREATE TABLE transactions (tx_index INTEGER, block_index INTEGER, tx_hash_id INTEGER, source_id INTEGER);
`;

let sqlite;
let db;

function run(sql, args){
    try {
        return runOnSqlite(sqlite, sql, args);
    } catch(error){
        error.message += '\nSQL: ' + sql;
        throw error;
    }
}

function insert(table, row){
    const columns = Object.keys(row);
    const values = columns.map(() => '?').join(',');
    run(`INSERT INTO ${table} (${columns.join(',')}) VALUES (${values})`, Object.values(row));
}

function clearTables(){
    for(const table of TABLES) sqlite.exec(`DELETE FROM ${table};`);
}

function seed(size){
    clearTables();
    insert('index_addresses', { id: 1, address: ADDRESS });
    insert('index_addresses', { id: 2, address: 'address-B' });
    insert('index_tickers', { id: 1, tick: TICK });
    insert('index_actions', { id: 1, action: 'SEND' });
    insert('index_actions', { id: 2, action: 'EXECUTE' });
    insert('index_statuses', { id: 1, status: 'valid' });
    insert('tokens', { id: 1, tick_id: 1, action_index: 1, supply: String(size), decimals: 0 });
    insert('balances', { address_id: null, tick_id: 1, amount: '1' });
    insert('mappings_actions', { action_index: null, type_id: 1, id: 1 });
    insert('blocks', { block_index: 100, block_time: 1700000000 });
    for(let index = 1; index <= size; index++) seedRow(index);
    seedInferredFee(size + 1);
}

function seedRow(index){
    const holderId = index + 10;
    const otherSource = index % 3 === 0;
    insert('index_addresses', { id: holderId, address: `holder-${index}` });
    insert('transactions', { tx_index: index, block_index: 100, tx_hash_id: index,
        source_id: otherSource ? 2 : 1 });
    insert('actions', { action_index: index, block_index: 100, tx_index: index,
        action_id: 1, source_id: otherSource ? 2 : (index % 2 ? 1 : null) });
    for(const table of ['credits', 'debits', 'escrows'])
        insert(table, { action_index: index, address_id: 1, tick_id: 1, amount: '1' });
    insert('fees', { action_index: index, tick_id: 1, method: 2 });
    insert('contract_executions', { action_index: index, contract_index: 1,
        caller_id: 1, gas_used: 1, gas_limit: 1, status_id: 1, block_index: 100 });
    insert('sends', { action_index: index, tick_id: 1, destination_id: 1, amount: '1', leg_ordinal: 0 });
    insert('sends', { action_index: index, tick_id: 1, destination_id: 2, amount: '1', leg_ordinal: 1 });
    insert('mappings_actions', { action_index: index, type_id: 1, id: 1 });
    insert('balances', { address_id: holderId, tick_id: 1, amount: '1' });
    insert('mints', { action_index: index, tick_id: 1, amount: '1' });
    insert('issues', { action_index: index, tick_id: 1 });
}

function seedInferredFee(index){
    insert('transactions', { tx_index: index, block_index: 100, tx_hash_id: index, source_id: 2 });
    insert('actions', { action_index: index, block_index: 100, tx_index: index,
        action_id: 2, source_id: 2 });
    insert('debits', { action_index: index, address_id: 1, tick_id: 1, amount: '1' });
    insert('contract_executions', { action_index: index, contract_index: 1,
        caller_id: 1, gas_used: 1, gas_limit: 1, status_id: 1, block_index: 100 });
}

function installDatabase(){
    const configInfo = createConfigInfoStub();
    db = new Database({ configInfo, util: new Utility(configInfo) });
    sinon.stub(db, 'doQuery').callsFake(async (config, sql, args) => {
        if(String(sql).includes('information_schema.COLUMNS')) return [];
        return run(sql, args);
    });
}

function countConfig(method, type, search){
    return makeConfig({ data: { method, type, search, query: { limit: 1 } } });
}

async function historyListTotal(){
    const config = countConfig('getHistory', 'token', TICK);
    config.data.sql.where.data = await db.getQueryWhereSql(config);
    const id = await db.getTickId(config, TICK);
    const rows = run(`SELECT COUNT(*) AS total FROM mappings_actions m
        WHERE ${config.data.sql.where.data}`, [id]);
    return Number(rows[0].total);
}

async function listTotal(method, type, search){
    if(method === 'getHistory') return historyListTotal();
    const config = countConfig(method, type, search);
    const [, args, count] = await db.getQuery(config);
    if(typeof count === 'number') return count;
    await resolveActionSource(db, config);
    let statement = Array.isArray(count) ? count[0] : count;
    if(TIP_TOTAL_METHODS.has(method)) statement = pruneCountJoins(statement);
    statement = laneStatement(config, statement);
    const baseArgs = listQueryArgs(db, config, Array.isArray(count) ? count[1] : args);
    return Number(run(statement, baseArgs)[0].total);
}

async function aggregate(method, type, search){
    const [counts] = await db.getData(countConfig(method, type, search));
    return counts;
}

function useFixture(size){
    before(function () {
        sqlite = new DatabaseSync(':memory:');
        sqlite.exec(SCHEMA);
    });
    beforeEach(() => {
        seed(size);
        installDatabase();
    });
    afterEach(() => sinon.restore());
}

describe('address tab counts against list totals', function () {
    useFixture(7);

    it('matches every visible address tab total', async function () {
        const counts = await aggregate('getAddressCounts', 'address', ADDRESS);
        const methods = { credits: 'getCredits', debits: 'getDebits', escrows: 'getEscrows',
            executions: 'getExecutions', fees: 'getFees', sends: 'getSends' };
        for(const [tab, method] of Object.entries(methods))
            expect(counts[tab], tab).to.equal(await listTotal(method, 'address', ADDRESS));
    });
});

describe('token tab counts against list totals', function () {
    useFixture(7);

    it('matches every visible token tab total', async function () {
        const counts = await aggregate('getTokenCounts', 'token', TICK);
        const methods = { history: 'getHistory', holders: 'getHolders', issues: 'getIssues',
            mints: 'getMints', sends: 'getSends' };
        for(const [tab, method] of Object.entries(methods))
            expect(counts[tab], tab).to.equal(await listTotal(method, 'token', TICK));
    });
});

describe('tab count statement bounds', function () {
    useFixture(5);

    async function statementCounts(size){
        sinon.restore();
        seed(size);
        installDatabase();
        await aggregate('getAddressCounts', 'address', ADDRESS);
        const address = db.doQuery.callCount;
        db.doQuery.resetHistory();
        await aggregate('getTokenCounts', 'token', TICK);
        return { address, token: db.doQuery.callCount };
    }

    it('keeps the statement count constant from 5 to 50 matching rows', async function () {
        expect(await statementCounts(5)).to.deep.equal({ address: 7, token: 2 });
        expect(await statementCounts(50)).to.deep.equal({ address: 7, token: 2 });
    });

    it('uses and tip-caches the list count statements for address fees and sends', async function () {
        sinon.stub(db, 'resultCacheGeneration').resolves(100);
        await aggregate('getAddressCounts', 'address', ADDRESS);
        await aggregate('getAddressCounts', 'address', ADDRESS);

        function countCalls(method){
            return db.doQuery.getCalls().filter((call) =>
                call.args[0].data.method === method && /^\s*SELECT\s+count/i.test(call.args[1]));
        }

        const feeCounts = countCalls('getFees');
        const sendCounts = countCalls('getSends');
        expect(feeCounts).to.have.length(1);
        expect(sendCounts).to.have.length(1);
        expect(feeCounts[0].args[1]).to.include('a2.address=?');
        expect(sendCounts[0].args[1]).to.include('m.action_index IN');
        expect(sendCounts[0].args[1]).to.include('UNION');
    });
});
