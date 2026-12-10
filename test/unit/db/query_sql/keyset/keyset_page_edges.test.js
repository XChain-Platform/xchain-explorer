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
 * Keyset page edges for the two lists that outgrow position paging from both
 * ends, getBlocks and getPriceSnapshots: the cursor taken from the last row of
 * page N reads exactly page N+1, in both directions, with the total unchanged.
 * blocks is built from the indexer's real DDL; price_snapshots is a table with
 * the same AUTO_INCREMENT primary key, since the real table is a hub mirror
 * read through a database-qualified name.
 */

'use strict';

const proxyquire = require('proxyquire');
const sinon      = require('sinon');
const { expect } = require('chai');
const Utility    = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig }           = require('../../../../fixtures/mock-query-args.js');
const { openIndexerTables, runOnSqlite } = require('../../../../helpers/indexer_ddl_sqlite.js');
const paging = require('../../../../../src/explorer/paging.js').methods;
const { assembleResponse } = require('../../../../../src/explorer/request/assemble_response.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

const ROWS  = 23;
const LIMIT = 5;

let sqlite, db, util;

// The row's cursor, whatever shape the reader gives it.
const keyOf = (method) => (r) => Number(method === 'getBlocks' ? r.block_index : r.id);

async function list(method, query){
    const config = makeConfig({ type: 'api', data: { method, search: undefined, type: null, query,
        sql: { order: null, limit: null }, offset: { action: undefined, start: false, stop: null } } });
    const [data, total] = await db.getData(config);
    const st = { cfg: config, data, total, response: {} };
    assembleResponse({ util, db, getPagingDataResults: paging.getPagingDataResults }, st);
    return st.response.json;
}

// Each page's last key, fed back as before, reads the next page with the total unchanged.
async function checkBeforeWalk(method){
    const key = keyOf(method);
    const all = (await list(method, { limit: '100' })).data.map(key);
    expect(all).to.have.lengthOf(ROWS);
    for(let n = 1; n * LIMIT < ROWS; n++){
        const page = await list(method, { limit: String(LIMIT), page: String(n) });
        const last = key(page.data[page.data.length - 1]);
        const next = await list(method, { limit: String(LIMIT), before: String(last) });
        expect(next.data.map(key), 'page ' + (n + 1)).to.deep.equal(all.slice(n * LIMIT, (n + 1) * LIMIT));
        expect(next.total).to.equal(ROWS);
        expect(next.next_before).to.equal(String(key(next.data[next.data.length - 1])));
    }
}

// The first key of page 3, fed back as after, reads page 2.
async function checkAfterPage(method){
    const key = keyOf(method);
    const all = (await list(method, { limit: '100' })).data.map(key);
    const page = await list(method, { limit: String(LIMIT), page: '3' });
    const first = key(page.data[0]);
    const up = await list(method, { limit: String(LIMIT), after: String(first) });
    expect(up.data.map(key)).to.deep.equal(all.slice(LIMIT, 2 * LIMIT));
    expect(up.total).to.equal(ROWS);
}

// Following next_after upward from zero visits every row once, in order.
async function checkAscendingWalk(method){
    const key = keyOf(method);
    const seen = [];
    let cursor = '0';
    for(let n = 0; n < 10 && cursor !== undefined; n++){
        const json = await list(method, { limit: String(LIMIT), after: cursor, sortorder: 'asc' });
        json.data.forEach((r) => seen.push(key(r)));
        cursor = json.next_after;
    }
    expect(seen).to.have.lengthOf(ROWS);
    expect(new Set(seen).size).to.equal(ROWS);
    expect(seen).to.deep.equal(seen.slice().sort((x, y) => x - y));
}

describe('API keyset page edges: getBlocks and getPriceSnapshots', function () {
    before(function () {
        sqlite = openIndexerTables(this, ['blocks']);
        if(!sqlite) return;
        sqlite.exec('CREATE TABLE price_snapshots (id INTEGER PRIMARY KEY AUTOINCREMENT, round_number INTEGER NOT NULL, coin_pair TEXT NOT NULL, price TEXT, reference_block INTEGER, reference_chain TEXT, block_timestamp INTEGER, validator_count INTEGER, consensus_round INTEGER, consensus_proof TEXT, status TEXT, created_at TEXT)');
    });

    beforeEach(function () {
        sqlite.exec('DELETE FROM blocks; DELETE FROM price_snapshots;');
        for(let i = 1; i <= ROWS; i++){
            sqlite.prepare('INSERT INTO blocks (block_index, block_time) VALUES (?, ?)').run(1000 + i, 1700000000 + i);
            sqlite.prepare('INSERT INTO price_snapshots (round_number, coin_pair, status) VALUES (?, ?, ?)').run(i, 'BTC-USD', 'finalized');
        }
        const configInfo = createConfigInfoStub();
        util = new Utility(configInfo);
        db   = new Database({ configInfo, util });
        db.oracleMirrorSource = () => ({ table: 'price_snapshots' });
        // The page and count statements run on the real tables; the per-block action counts are not under test.
        sinon.stub(db, 'doQuery').callsFake(async (c, q, a) =>
            (/FROM\s+(blocks b1|price_snapshots m)\b/.test(q) && !/UNION|action_index/.test(q)) ? runOnSqlite(sqlite, q, a) : []);
    });

    afterEach(() => sinon.restore());

    for(const method of ['getBlocks', 'getPriceSnapshots']){
        it(method + ': before = last key of page N reads exactly page N+1, total unchanged', () => checkBeforeWalk(method));
        it(method + ': after = first key of a page above reads the page above it, shown descending', () => checkAfterPage(method));
        it(method + ': an ascending walk by after visits every row once and ends empty', () => checkAscendingWalk(method));
    }
});
