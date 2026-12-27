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

function openFixture(hasOrdinal = true){
    const db = new DatabaseSync(':memory:');
    db.exec(`CREATE TABLE sends (action_index INTEGER, ${hasOrdinal ? 'leg_ordinal INTEGER,' : ''} tick_id INTEGER,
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

function seed(db = sqlite, hasOrdinal = true){
    for(const table of TABLES) db.exec('DELETE FROM ' + table + ';');
    const action = Number(db.prepare("INSERT INTO index_actions (action) VALUES ('SEND')").run().lastInsertRowid);
    const tick = Number(db.prepare("INSERT INTO index_tickers (tick) VALUES ('XCHAIN')").run().lastInsertRowid);
    const otherTick = Number(db.prepare("INSERT INTO index_tickers (tick) VALUES ('OTHER')").run().lastInsertRowid);
    const status = Number(db.prepare("INSERT INTO index_statuses (status) VALUES ('valid')").run().lastInsertRowid);
    const source = Number(db.prepare("INSERT INTO index_addresses (address) VALUES ('source')").run().lastInsertRowid);
    const first = Number(db.prepare("INSERT INTO index_addresses (address) VALUES ('first')").run().lastInsertRowid);
    const second = Number(db.prepare("INSERT INTO index_addresses (address) VALUES ('second')").run().lastInsertRowid);
    db.prepare('INSERT INTO blocks (block_index, block_time) VALUES (100, 1700000000)').run();
    const addAction = db.prepare('INSERT INTO actions (action_index, block_index, action_id, action_format, source_id) VALUES (?, 100, ?, 0, ?)');
    const legColumns = hasOrdinal ? 'action_index, leg_ordinal, tick_id, destination_id, amount, status_id'
        : 'action_index, tick_id, destination_id, amount, status_id';
    const addLeg = db.prepare(`INSERT INTO sends (${legColumns}) VALUES (${hasOrdinal ? '?, ?, ?, ?, ?, ?' : '?, ?, ?, ?, ?'})`);
    for(let index = 1; index <= TOTAL_ACTIONS; index++){
        addAction.run(index, action, source);
        const legs = index === 50 ? 40 : index === 49 ? 3 : index === 48 ? 12 : 2;
        for(let ordinal = 0; ordinal < legs; ordinal++){
            const legTick = index === 48 && ordinal % 2 ? otherTick : tick;
            const amount = index === 50 ? (ordinal === 0 ? '0.1' : ordinal === 1 ? '0.2' : '0')
                : index === 49 ? String(ordinal + 1) : index === 48 ? '1' : String(index + ordinal);
            addLeg.run(...(hasOrdinal ? [index, ordinal, legTick, ordinal % 2 ? second : first, amount, status]
                : [index, legTick, ordinal % 2 ? second : first, amount, status]));
        }
    }
}

async function routePage(limit, token, legacy = false, allLegs = false, database = sqlite, hasOrdinal = true){
    const explorer = new XChainExplorer(mockApp, createConfigInfoStub());
    explorer.db.schemaColumnMemo = { BTC: { 'sends:leg_ordinal': { present: hasOrdinal, at: Date.now() } } };
    const statements = [];
    sinon.stub(explorer.db, 'doQuery').callsFake(async (config, query, args) => {
        statements.push(query);
        return database.prepare(query).all(...(args || []));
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
    const query = { limit: String(limit) };
    if(allLegs) query.legs = 'all';
    await explorer.processRequest(mockReq(path, query), res);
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
            expect(five.body.data).to.have.length(token ? 23 : 27);
            expect(fifty.body.data).to.have.length(token ? 113 : 117);
        });
    }

    it('returns exact totals for 3 and 40 same-token legs and marks 12 mixed-token legs', async function () {
        const page = await routePage(3, false);
        expect(Number(page.body.total)).to.equal(TOTAL_ACTIONS);
        const forty = page.body.data.filter((row) => Number(row.action_index) === 50);
        const three = page.body.data.filter((row) => Number(row.action_index) === 49);
        const mixed = page.body.data.filter((row) => Number(row.action_index) === 48);
        expect(forty).to.have.length(10);
        expect(forty.map((row) => Number(row.legs_total))).to.deep.equal(Array(10).fill(40));
        expect(forty.map((row) => row.leg_total)).to.deep.equal(Array(10).fill('0.3'));
        expect(forty.map((row) => Number(row.mixed_tokens))).to.deep.equal(Array(10).fill(0));
        expect(forty.slice(0, 2).map((row) => row.amount)).to.deep.equal(['0.1', '0.2']);
        expect(three).to.have.length(3);
        expect(three.map((row) => Number(row.legs_total))).to.deep.equal([3, 3, 3]);
        expect(three.map((row) => row.leg_total)).to.deep.equal(['6', '6', '6']);
        expect(mixed).to.have.length(10);
        expect(mixed.map((row) => Number(row.legs_total))).to.deep.equal(Array(10).fill(12));
        expect(mixed.map((row) => row.leg_total)).to.deep.equal(Array(10).fill(null));
        expect(mixed.map((row) => Number(row.mixed_tokens))).to.deep.equal(Array(10).fill(1));
    });

    it('keeps list-all and token-filter capped shapes equal', async function () {
        for(const token of [false, true]){
            const page = await routePage(5, token);
            const legacy = await routePage(5, token, true);
            expect(page.statements.length).to.equal(legacy.statements.length);
            expect(JSON.stringify(page.body.data)).to.equal(JSON.stringify(legacy.body.data));
        }
    });

    it('returns every matching leg only for the API legs=all escape', async function () {
        const capped = await routePage(2, false);
        const full = await routePage(2, false, false, true);
        expect(capped.body.data).to.have.length(13);
        expect(full.body.data).to.have.length(43);
        expect(full.body.data.filter((row) => Number(row.action_index) === 50)).to.have.length(40);
        expect(full.statements).to.have.length(capped.statements.length);
    });

});

describe('GET /{COIN}/api/sends old replica compatibility', function () {
    afterEach(() => sinon.restore());

    it('returns every selected leg without leg_ordinal', async function () {
        const oldReplica = openFixture(false);
        seed(oldReplica, false);
        const page = await routePage(2, false, false, false, oldReplica, false);
        oldReplica.close();
        expect(page.status).to.equal(200);
        expect(page.body.data).to.have.length(43);
        expect(page.body.data.filter((row) => Number(row.action_index) === 50)).to.have.length(40);
        expect(page.body.data.every((row) => Number(row.legs_total) > 0)).to.equal(true);
    });
});
