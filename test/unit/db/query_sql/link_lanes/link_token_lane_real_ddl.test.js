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
 * The links of one token, read through getData and the page boundary against
 * tables built from the indexer's real DDL.
 *
 ********************************************************************/

'use strict';

const proxyquire = require('proxyquire');
const { expect } = require('chai');
const Utility = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');
const { openIndexerTables, runOnSqlite } = require('../../../../helpers/indexer_ddl_sqlite.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

const TABLES = ['blocks', 'transactions', 'actions', 'index_actions', 'index_addresses', 'index_transactions',
    'index_statuses', 'index_memos', 'index_tickers', 'index_coins', 'issues', 'links'];
const [BTC, DOGE] = [1, 3];
const [VALID, REFUSED] = [1, 2];
const REFUSED_TEXT = 'invalid: SOURCE (not current TICK owner)';
const TICKS = { ART: 1, 'ART.PRINT': 2, OTHER: 3, MANY: 4 };

let sqlite, statements;

const run = (sql, ...args) => sqlite.prepare(sql).run(...args);

function addAction(index, type) {
    run('INSERT INTO index_transactions (id, hash) VALUES (?, ?)', index, 'hash-' + index);
    run('INSERT INTO transactions (tx_index, block_index, tx_hash_id, source_id) VALUES (?, 100, ?, 1)', index, index);
    run('INSERT INTO actions (action_index, block_index, tx_index, action_id, action_format, source_id) VALUES (?, 100, ?, ?, 0, 1)',
        index, index, type);
}

function addIssue(index, tick, status = VALID) {
    addAction(index, 1);
    run('INSERT INTO issues (action_index, tick_id, status_id) VALUES (?, ?, ?)', index, TICKS[tick], status);
}

function addLink(index, [coin1, action1], [coin2, action2], status = VALID) {
    addAction(index, 2);
    run('INSERT INTO links (action_index, coin1_id, coin1_action_index, coin2_id, coin2_action_index, status_id) VALUES (?, ?, ?, ?, ?, ?)',
        index, coin1, action1, coin2, action2, status);
}

// ART is issued by action 10 and reissued by 11; 20 is a FILE and 21 a SEND of ART.
function seed() {
    run("INSERT INTO index_coins (id, coin) VALUES (1, 'BTC'), (3, 'DOGE')");
    run("INSERT INTO index_actions (id, action) VALUES (1, 'ISSUE'), (2, 'LINK'), (3, 'FILE'), (4, 'SEND')");
    run("INSERT INTO index_addresses (id, address) VALUES (1, 'owner')");
    run('INSERT INTO index_statuses (id, status) VALUES (1, ?), (2, ?)', 'valid', REFUSED_TEXT);
    run('INSERT INTO blocks (block_index, block_time) VALUES (100, 1000)');
    for (const [tick, id] of Object.entries(TICKS)) run('INSERT INTO index_tickers (id, tick) VALUES (?, ?)', id, tick);
    addIssue(10, 'ART');
    addIssue(11, 'ART');
    addIssue(12, 'ART.PRINT');
    addIssue(13, 'OTHER');
    addAction(20, 3);
    addAction(21, 4);
    addLink(30, [BTC, 20], [BTC, 10]);
    addLink(31, [BTC, 11], [BTC, 20]);
    addLink(32, [DOGE, 500], [BTC, 11]);
    addLink(33, [BTC, 20], [BTC, 10], REFUSED);
    addLink(34, [BTC, 10], [BTC, 11]);
    // None of these names an ISSUE of ART on this chain.
    addLink(40, [BTC, 20], [BTC, 12]);
    addLink(41, [BTC, 20], [BTC, 13]);
    addLink(42, [BTC, 20], [DOGE, 10]);
    addLink(43, [DOGE, 11], [BTC, 20]);
    addLink(44, [BTC, 20], [BTC, 21]);
}

function makeDb() {
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo) });
    db.baseCoin = { BTC: 'BTC', TBTC: 'BTC', DOGE: 'DOGE' };
    db.getCanonicalTick = async (_config, value) => value;
    db.resultCacheGeneration = async () => null;
    db.doQuery = async (_config, query, args) => {
        statements.push(query);
        return runOnSqlite(sqlite, query, args);
    };
    return db;
}

async function read(search, query = {}, extra = {}) {
    const config = makeConfig({ coin: 'BTC', type: 'api', ...extra, data: { method: 'getLinks', type: 'token', search, query, ...extra.data } });
    const [rows, total] = await makeDb().getData(config);
    return { rows, total, indexes: rows.map((row) => Number(row.action_index)) };
}

const turn = (search, action, offset, length) => read(search, { action, offset, length },
    { type: 'explorer', data: { offset: { action, start: offset, stop: null } } });

describe('links of one token', function () {
    beforeEach(function () {
        sqlite = openIndexerTables(this, TABLES);
        statements = [];
        if (sqlite) seed();
    });

    it('lists every link with an ISSUE of the token on either side, newest first', async function () {
        const { indexes, total } = await read('ART');
        expect(indexes).to.deep.equal([34, 33, 32, 31, 30]);
        expect(total).to.equal(5);
    });

    it('keeps a refused link with its own status', async function () {
        const { rows } = await read('ART');
        expect(rows.find((row) => Number(row.action_index) === 33).status).to.equal(REFUSED_TEXT);
        expect(rows.find((row) => Number(row.action_index) === 30).status).to.equal('valid');
    });

    it('names both actions and the transaction of a link', async function () {
        const { rows } = await read('ART');
        expect(rows.find((row) => Number(row.action_index) === 32)).to.include({
            action: 'LINK', coin1: 'DOGE', coin1_action_index: 500, coin2: 'BTC', coin2_action_index: 11, tx_hash: 'hash-32'
        });
    });

    it('keeps the links of a sub-token on the sub-token', async function () {
        expect((await read('ART.PRINT')).indexes).to.deep.equal([40]);
    });

    it('names this chain by its coin on a test network', async function () {
        expect((await read('ART', {}, { coin: 'TBTC' })).indexes).to.deep.equal([34, 33, 32, 31, 30]);
    });
});

describe('links of one token', function () {
    beforeEach(function () {
        sqlite = openIndexerTables(this, TABLES);
        statements = [];
        if (sqlite) seed();
    });

    it('answers empty for a coin name and for a token that does not exist', async function () {
        for (const search of ['BTC', 'NOSUCH']) {
            const { indexes, total } = await read(search);
            expect([search, indexes, total]).to.deep.equal([search, [], 0]);
        }
    });

    it('pages by cursor and by position without a gap', async function () {
        expect((await read('ART', { limit: 2 })).indexes).to.deep.equal([34, 33]);
        expect((await read('ART', { limit: 2, before: '33' })).indexes).to.deep.equal([32, 31]);
        expect((await read('ART', { limit: 2, page: 3 })).indexes).to.deep.equal([30]);
    });

    it('pages the older page feed inside the same links', async function () {
        expect((await turn('ART', 'first', null, 2)).indexes).to.deep.equal([34, 33]);
        expect((await turn('ART', 'next', 33, 2)).indexes).to.deep.equal([32, 31]);
        expect((await turn('ART', 'last', null, 2)).indexes).to.include(30);
        expect((await turn('OTHER', 'first', null, 2)).indexes).to.deep.equal([41]);
    });

    it('reads 5 and 60 links with the same two statements', async function () {
        await read('ART');
        const few = statements.length;
        addIssue(100, 'MANY');
        for (let index = 101; index <= 160; index += 1) addLink(index, [BTC, 20], [BTC, 100]);
        statements = [];
        const { rows, total } = await read('MANY', { limit: 100 });
        expect([rows.length, total]).to.deep.equal([60, 60]);
        expect([few, statements.length]).to.deep.equal([2, 2]);
    });
});
