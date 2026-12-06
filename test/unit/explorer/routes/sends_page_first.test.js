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
 * The sends API pages action ids before decorating their legs. These route
 * tests run through the shipping route and count the statements received by
 * doQuery at small and full page sizes.
 *
 *********************************************************************/

'use strict';

const proxyquire = require('proxyquire');
const sinon      = require('sinon');
const { expect } = require('chai');
const { DatabaseSync } = require('node:sqlite');
const { createConfigInfoStub } = require('../../../fixtures/mock-config.js');
const { mockReq, mockRes }     = require('../../../fixtures/mock-query-args.js');

const Database = proxyquire('../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

const mockApp = { use: () => {}, get: () => {}, post: () => {}, enable: () => {} };
const expressMock = () => mockApp;
expressMock.static = () => {};
expressMock.json   = () => {};

const XChainExplorer = proxyquire('../../../../src/XChainExplorer.js', {
    express: expressMock,
    './db/index.js': Database
});

const TABLES = ['sends', 'actions', 'blocks', 'transactions', 'index_actions', 'index_addresses',
    'index_memos', 'index_statuses', 'index_transactions', 'index_tickers'];
const TOTAL_ACTIONS = 50;
let sqlite;

function openFixture(){
    const db = new DatabaseSync(':memory:');
    db.exec(`CREATE TABLE sends (action_index INTEGER, leg_ordinal INTEGER, tick_id INTEGER,
            destination_id INTEGER, amount TEXT, memo_id INTEGER, status_id INTEGER);
        CREATE TABLE actions (action_index INTEGER, block_index INTEGER, tx_index INTEGER,
            action_id INTEGER, action_format INTEGER, source_id INTEGER);
        CREATE TABLE blocks (block_index INTEGER, block_time INTEGER);
        CREATE TABLE transactions (tx_index INTEGER, tx_hash_id INTEGER, source_id INTEGER);
        CREATE TABLE index_actions (id INTEGER PRIMARY KEY, action TEXT);
        CREATE TABLE index_addresses (id INTEGER PRIMARY KEY, address TEXT);
        CREATE TABLE index_memos (id INTEGER PRIMARY KEY, memo TEXT);
        CREATE TABLE index_statuses (id INTEGER PRIMARY KEY, status TEXT);
        CREATE TABLE index_transactions (id INTEGER PRIMARY KEY, hash TEXT);
        CREATE TABLE index_tickers (id INTEGER PRIMARY KEY, tick TEXT);`);
    return db;
}

function seed(){
    for(const table of TABLES) sqlite.exec('DELETE FROM ' + table + ';');
    const action = Number(sqlite.prepare("INSERT INTO index_actions (action) VALUES ('SEND')").run().lastInsertRowid);
    const tick = Number(sqlite.prepare("INSERT INTO index_tickers (tick) VALUES ('XCHAIN')").run().lastInsertRowid);
    const status = Number(sqlite.prepare("INSERT INTO index_statuses (status) VALUES ('valid')").run().lastInsertRowid);
    const source = Number(sqlite.prepare("INSERT INTO index_addresses (address) VALUES ('source')").run().lastInsertRowid);
    const first = Number(sqlite.prepare("INSERT INTO index_addresses (address) VALUES ('first')").run().lastInsertRowid);
    const second = Number(sqlite.prepare("INSERT INTO index_addresses (address) VALUES ('second')").run().lastInsertRowid);
    sqlite.prepare('INSERT INTO blocks (block_index, block_time) VALUES (100, 1700000000)').run();
    const addAction = sqlite.prepare('INSERT INTO actions (action_index, block_index, action_id, action_format, source_id) VALUES (?, 100, ?, 0, ?)');
    const addLeg = sqlite.prepare('INSERT INTO sends (action_index, leg_ordinal, tick_id, destination_id, amount, status_id) VALUES (?, ?, ?, ?, ?, ?)');
    for(let index = 1; index <= TOTAL_ACTIONS; index++){
        addAction.run(index, action, source);
        addLeg.run(index, 0, tick, first, String(index), status);
        addLeg.run(index, 1, tick, second, String(index + 100), status);
    }
}

async function routePage(limit, token, legacy = false){
    const explorer = new XChainExplorer(mockApp, createConfigInfoStub());
    explorer.db.schemaColumnMemo = { BTC: { 'sends:leg_ordinal': { present: true, at: Date.now() } } };
    const statements = [];
    sinon.stub(explorer.db, 'doQuery').callsFake(async (config, query, args) => {
        statements.push(query);
        return sqlite.prepare(query).all(...(args || []));
    });
    if(legacy){
        const getSends = explorer.db.getSends.bind(explorer.db);
        sinon.stub(explorer.db, 'getSends').callsFake(async (config) => {
            const type = config.data.type;
            config.data.type = 'destination';
            const result = await getSends(config);
            config.data.type = type;
            return result;
        });
    }
    const path = token ? '/BTC/api/sends/XCHAIN/token' : '/BTC/api/sends';
    const res = mockRes();
    await explorer.processRequest(mockReq(path, { limit: String(limit) }), res);
    return { body: JSON.parse(res._body), status: res._status, statements };
}

describe('GET /{COIN}/api/sends page-first reads', function () {
    before(function () { sqlite = openFixture(); });
    beforeEach(seed);
    afterEach(() => sinon.restore());

    for(const token of [false, true]){
        it('keeps statement count fixed for 5 and 50 actions' + (token ? ' with a token filter' : ''), async function () {
            const five = await routePage(5, token);
            const fifty = await routePage(50, token);
            expect(five.status).to.equal(200);
            expect(fifty.status).to.equal(200);
            expect(five.statements).to.have.length(token ? 4 : 3);
            expect(fifty.statements).to.have.length(five.statements.length);
            expect(five.statements.some((sql) => sql.includes('page_actions AS'))).to.equal(true);
            expect(five.statements.some((sql) => sql.includes('filtered_sends'))).to.equal(false);
            expect(five.body.data).to.have.length(10);
            expect(fifty.body.data).to.have.length(100);
        });
    }

    it('returns both legs in stored order for every selected action', async function () {
        const page = await routePage(5, true);
        expect(Number(page.body.total)).to.equal(TOTAL_ACTIONS);
        expect(page.body.data.map((row) => [Number(row.action_index), row.destination])).to.deep.equal([
            [50, 'first'], [50, 'second'], [49, 'first'], [49, 'second'], [48, 'first'],
            [48, 'second'], [47, 'first'], [47, 'second'], [46, 'first'], [46, 'second']
        ]);
    });

    it('keeps list-all and token-filter row bytes equal to the prior plan', async function () {
        for(const token of [false, true]){
            const page = await routePage(5, token);
            const legacy = await routePage(5, token, true);
            expect(page.statements.length).to.equal(legacy.statements.length);
            expect(JSON.stringify(page.body.data)).to.equal(JSON.stringify(legacy.body.data));
        }
    });
});
