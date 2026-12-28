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
 **********************************************************************/

'use strict';

const fs = require('fs');
const path = require('path');
const { sinon, expect, makeDb, cfg } = require('../support/helpers.js');
const { loadIndexerSchema, assertIndexerQueryShape } =
    require('../../../../../../src/action-detail/indexer_schema_contract.js');

const EXPLORER_ROOT = path.resolve(__dirname, '../../../../../..');
const INDEXER_ROOT = process.env.XCHAIN_INDEXER_DIR
    ? path.resolve(process.env.XCHAIN_INDEXER_DIR)
    : path.resolve(EXPLORER_ROOT, '../xchain-indexer');
const BALANCES_DDL_PATH = path.resolve(INDEXER_ROOT, 'src/sql/balances.sql');
const BALANCES_DDL = fs.readFileSync(BALANCES_DDL_PATH, 'utf8');
const INDEXER_SCHEMA = loadIndexerSchema(EXPLORER_ROOT, process.env);

function balanceColumns(ddl) {
    const table = ddl.match(/CREATE\s+TABLE\s+`?balances`?\s*\(([\s\S]*?)\n\)\s*ENGINE/i);
    expect(table, 'real balances DDL must declare the table').to.not.equal(null);
    return new Set([...table[1].matchAll(/^\s*`?([a-zA-Z_$][\w$]*)`?\s+[a-zA-Z]/gm)]
        .map((match) => match[1]));
}

function balanceIndexes(ddl) {
    const indexes = new Map();
    const pattern = /CREATE\s+(?:UNIQUE\s+)?INDEX\s+`?([a-zA-Z_$][\w$]*)`?\s+ON\s+`?balances`?\s*\(([^)]+)\)/gi;
    for (const match of ddl.matchAll(pattern)) {
        indexes.set(match[1], match[2].split(',').map((column) => column.trim().replace(/`/g, '')));
    }
    return indexes;
}

function assertBalanceSql(sql, ddl) {
    expect(assertIndexerQueryShape(sql, INDEXER_SCHEMA)).to.be.greaterThan(0);
    const columns = balanceColumns(ddl);
    for (const match of sql.matchAll(/\bm\.([a-zA-Z_$][\w$]*)/g))
        expect(columns.has(match[1]), 'balances column absent from real DDL: ' + match[1]).to.equal(true);
    const indexes = balanceIndexes(ddl);
    expect(indexes.get('addr_tick'), 'real balances DDL must declare addr_tick')
        .to.deep.equal(['address_id', 'tick_id']);
    for (const hint of sql.matchAll(/FORCE\s+INDEX\s*\(\s*`?([a-zA-Z_$][\w$]*)`?\s*\)/gi))
        expect(indexes.has(hint[1]), 'query forces an index absent from real DDL: ' + hint[1]).to.equal(true);
}

function withoutAddrTick(ddl) {
    return ddl.replace(/CREATE\s+UNIQUE\s+INDEX\s+addr_tick\s+ON\s+balances\s*\([^;]+;\s*/i, '');
}

describe('Database#getAddressBalancesPage', function () {
    afterEach(() => sinon.restore());

    it('uses a fixed-size primary-key cursor without OFFSET', async function () {
        const db = makeDb();
        let sql;
        let args;
        sinon.stub(db, 'doQuery').callsFake(async (config, query, values) => {
            assertBalanceSql(query, BALANCES_DDL);
            sql = query;
            args = values;
            return [{ balance_cursor: 41n, tick: 'XCHAIN', amount: '10' }];
        });

        const page = await db.getAddressBalancesPage(cfg(), 'addr1', '40', '90');

        expect(sql).to.include('m.tick_id>?');
        expect(sql).to.include('m.tick_id<=?');
        expect(sql).to.not.include('FORCE INDEX');
        expect(sql).to.include('ORDER BY m.tick_id ASC');
        expect(sql).to.include('LIMIT ?');
        expect(sql).to.not.include('OFFSET');
        expect(args).to.deep.equal(['addr1', 'addr1', '40', '90', 100]);
        expect(page).to.deep.equal({
            balances: [{ tick: 'XCHAIN', amount: '10' }], nextCursor: '41', done: true
        });
    });

    it('marks a full page for another keyed read', async function () {
        const db = makeDb();
        const rows = Array.from({ length: 100 }, (unused, i) => ({
            balance_cursor: BigInt(i + 1), tick: 'T' + i, amount: String(i)
        }));
        sinon.stub(db, 'doQuery').resolves(rows);

        const page = await db.getAddressBalancesPage(cfg(), 'addr1', '0', '200');

        expect(page.balances).to.have.lengthOf(100);
        expect(page.nextCursor).to.equal('100');
        expect(page.done).to.equal(false);
        expect(page.balances[99]).to.deep.equal({ tick: 'T99', amount: '99' });
    });
});

describe('Database#getAddressBalancesPage', function () {
    afterEach(() => sinon.restore());

    it('captures a one-row high-water mark before paging', async function () {
        const db = makeDb();
        let sql;
        sinon.stub(db, 'doQuery').callsFake(async (config, query) => {
            assertBalanceSql(query, BALANCES_DDL);
            sql = query;
            return [{ balance_cursor: 700n }];
        });

        const ceiling = await db.getAddressBalanceCeiling(cfg(), 'addr1');

        expect(ceiling).to.equal('700');
        expect(sql).to.not.include('FORCE INDEX');
        expect(sql).to.include('ORDER BY m.tick_id DESC');
        expect(sql).to.include('LIMIT 1');
        expect(sql).to.not.include('OFFSET');
    });

    it('fails the SQL contract when the real cursor index or column is absent', async function () {
        const db = makeDb();
        const queries = [];
        sinon.stub(db, 'doQuery').callsFake(async (config, query) => {
            queries.push(query);
            return [];
        });
        await db.getAddressBalanceCeiling(cfg(), 'addr1');
        await db.getAddressBalancesPage(cfg(), 'addr1', '0', '100');

        const noIndex = withoutAddrTick(BALANCES_DDL);
        expect(noIndex).to.not.equal(BALANCES_DDL);
        expect(() => queries.forEach((query) => assertBalanceSql(query, noIndex)))
            .to.throw('real balances DDL must declare addr_tick');

        const noCursor = BALANCES_DDL.replace(/^\s*tick_id\s+[^\n]+\n/m, '');
        expect(noCursor).to.not.equal(BALANCES_DDL);
        expect(() => queries.forEach((query) => assertBalanceSql(query, noCursor)))
            .to.throw('balances column absent from real DDL: tick_id');
    });
});
