/*********************************************************************
 *
 * Copyright © 2025–2027 Dankest, LLC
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
 *
 * The real Database readers over an in-memory copy of the indexer's tables,
 * with every statement counted.
 *
 ********************************************************************/

'use strict';

const proxyquire = require('proxyquire').noCallThru();
const { openIndexerTables, runOnSqlite } = require('../../../../helpers/indexer_ddl_sqlite.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', {
        mariadb: { createPool: () => ({}) }
    })
});

const TABLES = ['index_addresses', 'index_tickers', 'index_transactions', 'index_actions', 'index_statuses', 'index_memos',
    'index_coins', 'index_fiats', 'blocks', 'transactions', 'actions', 'balances', 'tokens', 'credits', 'mints', 'sends',
    'airdrops', 'destroys', 'batches'];
const CONFIG = {
    COIN_PREFIXES: { mainnet: '', testnet: 'T', regtest: 'R' },
    COIN_NETWORKS: { BTC: 'Bitcoin', LTC: 'Litecoin', DOGE: 'Dogecoin' }
};
const ACTION_IDS = { MINT: 1, SEND: 2, AIRDROP: 3, DESTROY: 4, BATCH: 5, NEWTYPE: 6, EXECUTE: 7 };
const SOURCE = '1XChain3M4uRwcHqt4XuhVBUQ8cL4qQsA';
const HASH = 'ab'.repeat(32);

/** A host whose database answers from sqlite; `answer` may take over a statement. */
function createHost(sqlite, answer){
    const configInfo = { getConfig: async () => CONFIG, onConfigChanged: () => {}, env: {} };
    const util = { isNull: (value) => value === null || value === undefined, isNumeric: (value) => Number.isFinite(Number(value)) };
    const db = new Database({ util, configInfo });
    const statements = [];
    const run = async (config, query, args) => {
        statements.push({ query, args });
        const own = answer && answer(query, args);
        if(own) return own;
        if(!sqlite) return [];
        return runOnSqlite(sqlite, query.replace(/COLLATE utf8_bin/g, 'COLLATE BINARY'), args);
    };
    db.doQuery = run;
    db.doDecoderQuery = run;
    return { host: { db, configInfo, util }, statements };
}

function insert(sqlite, table, row){
    const names = Object.keys(row);
    sqlite.prepare(`INSERT INTO ${table} (${names.join(',')}) VALUES (${names.map(() => '?').join(',')})`).run(...Object.values(row));
}

/** The names, one block and one sender every test starts from. */
function seedBase(sqlite){
    insert(sqlite, 'index_addresses', { id: 1, address: SOURCE, block_index: 1 });
    insert(sqlite, 'index_tickers', { id: 1, tick: 'XCHAIN' });
    insert(sqlite, 'index_tickers', { id: 2, tick: 'SECOND' });
    insert(sqlite, 'index_statuses', { id: 1, status: 'valid' });
    insert(sqlite, 'index_statuses', { id: 2, status: 'invalid: insufficient funds' });
    for(const [action, id] of Object.entries(ACTION_IDS)) insert(sqlite, 'index_actions', { id, action });
    insert(sqlite, 'blocks', { block_index: 982677, block_time: 1798843492 });
}

function addTransaction(sqlite, txIndex, hash){
    insert(sqlite, 'index_transactions', { id: txIndex, hash });
    insert(sqlite, 'transactions', { tx_index: txIndex, block_index: 982677, tx_hash_id: txIndex, source_id: 1 });
}

function addAction(sqlite, index, type, txIndex, format = 0){
    insert(sqlite, 'actions', { action_index: index, block_index: 982677, tx_index: txIndex, action_id: ACTION_IDS[type], action_format: format, source_id: 1 });
}

module.exports = { TABLES, CONFIG, SOURCE, HASH, openIndexerTables, createHost, insert, seedBase, addTransaction, addAction };
