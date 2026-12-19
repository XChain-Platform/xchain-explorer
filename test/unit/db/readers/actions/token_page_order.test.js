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
 ********************************************************************/

'use strict';

const { expect } = require('chai');
const proxyquire = require('proxyquire');
const Utility = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

let sqlite;
let db;

function setUpDatabase(){
    let DatabaseSync;
    try { ({ DatabaseSync } = require('node:sqlite')); }
    catch (e) { this.skip(); return; }
    sqlite = new DatabaseSync(':memory:');
    sqlite.exec(`
        CREATE TABLE tokens (
            id INTEGER PRIMARY KEY, tick_id INTEGER, action_index INTEGER, owner_id INTEGER,
            supply TEXT, max_supply TEXT, max_mint TEXT, decimals INTEGER,
            lock_max_supply INTEGER, lock_mint INTEGER, lock_mint_supply INTEGER,
            lock_max_mint INTEGER, lock_description INTEGER, lock_sleep INTEGER,
            lock_callback INTEGER
        );
        CREATE TABLE actions (action_index INTEGER, block_index INTEGER, tx_index INTEGER);
        CREATE TABLE blocks (block_index INTEGER, block_time INTEGER);
        CREATE TABLE transactions (tx_index INTEGER, tx_hash_id INTEGER);
        CREATE TABLE index_addresses (id INTEGER);
        CREATE TABLE index_transactions (id INTEGER, hash TEXT);
        CREATE TABLE index_tickers (id INTEGER PRIMARY KEY, tick TEXT UNIQUE);
        INSERT INTO index_tickers VALUES (1, 'ROOT.ZETA'), (2, 'ROOT.ALPHA');
        INSERT INTO tokens (id, tick_id, action_index) VALUES (1, 1, 101), (2, 2, 102);
        INSERT INTO actions VALUES (101, 501, NULL), (102, 502, NULL);
        INSERT INTO blocks VALUES (501, 1700000001), (502, 1700000002);
    `);
    const configInfo = createConfigInfoStub();
    db = new Database({ configInfo, util: new Utility(configInfo) });
}

function config(type, search, where){
    return makeConfig({
        type: 'api',
        data: {
            method: 'getTokens', type, search,
            sql: { order: 'DESC', limit: 100, where: { data: where, offset: '' } }
        }
    });
}

async function rows(type, search, where){
    const [query, args] = await db.getTokens(config(type, search, where));
    return sqlite.prepare(query).all(...args);
}

describe('getTokens page 1 order', function () {
    before(setUpDatabase);

    it('keeps the unfiltered list in the original id order', async function () {
        const result = await rows(null, null, 'm.action_index IS NOT NULL');
        expect(result.map(row => Number(row.id))).to.deep.equal([2, 1]);
        expect(result.map(row => row.tick)).to.deep.equal(['ROOT.ALPHA', 'ROOT.ZETA']);
    });

    for(const type of ['token', 'subtoken']){
        it('keeps the ' + type + ' list in the original ticker order', async function () {
            const result = await rows(type, 'ROOT', 'm.action_index IS NOT NULL AND t3.tick LIKE ?');
            expect(result.map(row => Number(row.id))).to.deep.equal([1, 2]);
            expect(result.map(row => row.tick)).to.deep.equal(['ROOT.ZETA', 'ROOT.ALPHA']);
        });
    }
});
