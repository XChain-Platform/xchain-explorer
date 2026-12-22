/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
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

const tuples = [
    [12, 0],
    [11, 0],
    [10, 0],
    [10, 1],
    [10, 2],
    [9, 0],
];

function comparePart(left, right){
    return left < right ? -1 : left > right ? 1 : 0;
}

function follows(tuple, values, ops){
    return tuple.some((value, idx) => tuple.slice(0, idx).every((prefix, prefixIdx) => (
        prefix == values[prefixIdx]
    )) && (ops[idx] == '<' ? value < values[idx] : value > values[idx]));
}

function compare(left, right, orders){
    for(let idx = 0; idx < left.length; idx++){
        let compared = comparePart(left[idx], right[idx]);
        if(compared) return compared * (orders[idx] == 'ASC' ? 1 : -1);
    }
    return 0;
}

function anchor(tuple){
    return {
        action_index: tuple[0], section_index: tuple[1], chain: 'BTC', status: 'valid'
    };
}

function makeDb(){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo) });
    let reads = 0;
    const queries = [];
    db.doQuery = async (config, sql) => {
        reads += 1;
        if(/^\s*SELECT\s+count\(/i.test(sql)) return [{ total: tuples.length }];
        queries.push(sql);
        let keyset = config.data.sql.keyset;
        let selected = keyset
            ? tuples.filter(tuple => follows(tuple, keyset.values, keyset.ops))
            : tuples.slice();
        let orders = config.data.sql.keysetPartOrders || [config.data.sql.order, 'ASC'];
        selected.sort((left, right) => compare(left, right, orders));
        return selected.slice(0, config.data.sql.limit).map(anchor);
    };
    return { db, queries, reads: () => reads };
}

async function page(db, query){
    const config = makeConfig({
        type: 'api', data: { method: 'getAnchors', type: null, search: null, query }
    });
    const [rows] = await db.getData(config);
    return rows.map(row => [row.action_index, row.section_index]);
}

async function crossesBoundary(){
    const { db } = makeDb();
    const first = await page(db, { limit: 3 });
    const second = await page(db, { limit: 3, before: JSON.stringify(first[2]) });
    const back = await page(db, { limit: 3, after: JSON.stringify(second[0]) });

    expect(first.concat(second)).to.deep.equal(tuples);
    expect(new Set(first.concat(second).map((tuple) => JSON.stringify(tuple))).size).to.equal(tuples.length);
    expect(back).to.deep.equal(first);
}

async function walksAscending(){
    const { db } = makeDb();
    const ascending = tuples.slice().sort((left, right) => compare(left, right, ['ASC', 'ASC']));
    const first = await page(db, { limit: 3, sortorder: 'asc' });
    const second = await page(db, {
        limit: 3, sortorder: 'asc', after: JSON.stringify(first[2])
    });
    const back = await page(db, {
        limit: 3, sortorder: 'asc', before: JSON.stringify(second[0])
    });

    expect(first.concat(second)).to.deep.equal(ascending);
    expect(new Set(first.concat(second).map((tuple) => JSON.stringify(tuple))).size).to.equal(tuples.length);
    expect(back).to.deep.equal(first);
}

async function bindsBoundaries(){
    const nextDesc = makeDb();
    await page(nextDesc.db, { limit: 3, before: '[10,0]' });
    expect(nextDesc.queries[0]).to.include(
        '((m.action_index < ?) OR (m.action_index = ? AND m.section_index > ?))'
    );
    expect(nextDesc.queries[0]).to.include('ORDER BY m.action_index DESC, m.section_index ASC');

    const prevDesc = makeDb();
    await page(prevDesc.db, { limit: 3, after: '[10,1]' });
    expect(prevDesc.queries[0]).to.include(
        '((m.action_index > ?) OR (m.action_index = ? AND m.section_index < ?))'
    );
    expect(prevDesc.queries[0]).to.include('ORDER BY m.action_index ASC, m.section_index DESC');

    const nextAsc = makeDb();
    await page(nextAsc.db, { limit: 3, sortorder: 'asc', after: '[10,0]' });
    expect(nextAsc.queries[0]).to.include(
        '((m.action_index > ?) OR (m.action_index = ? AND m.section_index > ?))'
    );
    expect(nextAsc.queries[0]).to.include('ORDER BY m.action_index ASC, m.section_index ASC');

    const prevAsc = makeDb();
    await page(prevAsc.db, { limit: 3, sortorder: 'asc', before: '[10,1]' });
    expect(prevAsc.queries[0]).to.include(
        '((m.action_index < ?) OR (m.action_index = ? AND m.section_index < ?))'
    );
    expect(prevAsc.queries[0]).to.include('ORDER BY m.action_index DESC, m.section_index DESC');
}

async function keepsReadCountFixed(){
    const small = makeDb();
    await page(small.db, { limit: 2, before: '[12,1]' });
    const large = makeDb();
    await page(large.db, { limit: 6, before: '[12,1]' });
    expect(small.reads()).to.equal(2);
    expect(large.reads()).to.equal(2);
}

describe('API composite keyset paging', function () {
    it('crosses a boundary inside one action exactly once and chains back', crossesBoundary);
    it('mirrors the mixed cursor for an ascending walk and chains back', walksAscending);
    it('binds each mixed-direction boundary and reverses both columns for Previous', bindsBoundaries);
    it('keeps the database read count fixed as the requested size grows', keepsReadCountFixed);
});
