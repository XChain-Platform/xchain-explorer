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
 * The indexed address and block lanes against every routed list reader.
 *
 * The lanes rewrite a2.address=? and b1.block_index=? into predicates on the
 * actions columns those joins resolve to, which is only the same row set when
 * the reader's joins say so. These cases read the joins out of the installed
 * readers' own SQL: every method in a lane carries the join that makes the
 * rewrite exact, every reader with that join is in the lane, and every query
 * a lane builds binds exactly as many values as it has placeholders.
 *
 ********************************************************************/

'use strict';

const proxyquire = require('proxyquire');
const { expect } = require('chai');
const Utility    = require('../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../fixtures/mock-config.js');
const { makeConfig }           = require('../../../fixtures/mock-query-args.js');
const { listQueryArgs }        = require('../../../../src/db/query_sql/data_rows.js');
const { boundaryWhere }        = require('../../../../src/db/query_sql/offset_boundaries.js');
const lanes = require('../../../../src/db/query_sql/where_source_lanes.js');
const { DEFAULT_ANCHOR, whereAnchor } = require('../../../../src/db/query_sql/where_anchors.js');
const apiRoutes      = require('../../../../src/explorer/routes/api_methods.js');
const explorerRoutes = require('../../../../src/explorer/routes/explorer_feeds.js');

const Database = proxyquire('../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

const ADDRESS_ID      = 7;
const SOURCE_JOIN     = 'COALESCE(a1.source_id, t1.source_id)';
const ACTION_BLOCK_ON = 'b1 ON (b1.block_index=a1.block_index)';

function makeDb() {
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo) });
    db.getAddressId = async () => ADDRESS_ID;
    db.doQuery = async (config, sql) =>
        (String(sql).includes('FROM index_addresses WHERE address=?') ? [{ id: ADDRESS_ID }] : []);
    return db;
}

// Every [method, type] pair the two route tables accept.
function routedPairs() {
    const pairs = new Map();
    const walk = (node) => {
        for (const value of Object.values(node)) {
            if (Array.isArray(value) && typeof value[0] === 'string') {
                const types = Array.isArray(value[1]) ? value[1] : (value[1] ? [value[1]] : []);
                for (const type of types) pairs.set(value[0] + '|' + type, [value[0], type]);
            } else if (value && typeof value === 'object') {
                walk(value);
            }
        }
    };
    walk(apiRoutes);
    walk(explorerRoutes);
    return [...pairs.values()];
}

// Readers that serve only from a co-located hub DB refuse to build here. None
// is in either lane, and a lane method that failed to build would fail loudly.
const HUB_ONLY_READERS = new Set(['getCheckpoint']);
const NON_LIST_READERS = new Set([...HUB_ONLY_READERS, 'getAddressCounts', 'getTokenCounts', 'getDeployChunkGroup']);

// Readers bound to one chain refuse every other, so they build on their own route code.
const CHAIN_BOUND_READERS = { getRollcalls: 'DOGE' };

// Builds one request the way getQuery does: the data-WHERE first, then the reader.
async function build(db, method, type) {
    const config = makeConfig({ coin: CHAIN_BOUND_READERS[method] || 'BTC', data: { method, type, search: 'ADDR' } });
    const where  = await db.getQueryWhereSql(config);
    config.data.sql.where.data = where;
    const [query, args, count] = await db[method](config);
    return { config, where, query, args, count };
}

function placeholders(sql) {
    return (String(sql).match(/\?/g) || []).length;
}

function readerSql(built) {
    return [built.query, built.count].filter((sql) => typeof sql === 'string');
}

// The action-list readers: the ones anchored on m.action_index. The id-keyed
// hub mirrors carry no actions join and refuse to build without a hub DB.
const LANE_TYPES = new Set(['address', 'source', 'block']);
const PAIRS = routedPairs().filter(([method, type]) =>
    LANE_TYPES.has(type) && typeof Database.prototype[method] === 'function'
    && whereAnchor(method) === DEFAULT_ANCHOR && !NON_LIST_READERS.has(method));

describe('indexed lanes: scope', function () {
    it('leaves out only hub-only readers, none of which is in a lane', function () {
        for (const method of HUB_ONLY_READERS) {
            expect(lanes.ACTION_SOURCE_METHODS.has(method)).to.equal(false);
            expect(lanes.ACTION_BLOCK_METHODS.has(method)).to.equal(false);
        }
    });
});

describe('indexed source lane: which readers take it', function () {
    let db;
    beforeEach(() => { db = makeDb(); });

    it('every method in the lane reaches the address through the action and its transaction', async function () {
        for (const [method, type] of PAIRS) {
            const built = await build(db, method, type);
            if (!built.where.includes(lanes.ACTION_SOURCE_SQL)) continue;
            for (const sql of readerSql(built)) {
                expect(sql, method).to.match(/\bactions\s+a1\b/);
                expect(sql, method).to.match(/\btransactions\s+t1\b/);
                if (method !== 'getCoinpayExpires')
                    expect(sql, method).to.include(SOURCE_JOIN);
            }
        }
    });

    it('every reader whose source join is the action source takes the indexed lane', async function () {
        for (const [method, type] of PAIRS) {
            if (type === 'block') continue;
            const built = await build(db, method, type);
            if (!/ AND a2\.address=\?$/.test(built.where)) continue;
            for (const sql of readerSql(built))
                expect(sql, `${method} ${type}: a2 joins the action source, so a2.address=? scans`)
                    .to.not.match(/a2 ON \(a2\.id=COALESCE\(a1\.source_id, t1\.source_id\)\)/);
        }
    });

    it('fixes the coinpays and coinpay expires address lanes, which have no a2 address join', async function () {
        for (const method of ['getCoinpays', 'getCoinpayExpires']) {
            const built = await build(db, method, 'address');
            expect(built.where).to.include(lanes.ACTION_SOURCE_SQL);
            for (const sql of readerSql(built))
                expect(sql).to.not.match(/a2\.address/);
        }
    });
});

describe('indexed block lane: which readers take it', function () {
    let db;
    beforeEach(() => { db = makeDb(); });

    it('every method in the lane joins blocks on the action block in both queries', async function () {
        for (const [method, type] of PAIRS) {
            if (type !== 'block') continue;
            const built = await build(db, method, type);
            if (!built.where.endsWith(' AND a1.block_index=?')) continue;
            for (const sql of readerSql(built))
                expect(sql, method).to.include(ACTION_BLOCK_ON);
        }
    });

    it('every reader that joins blocks on the action block takes the indexed lane', async function () {
        for (const [method, type] of PAIRS) {
            if (type !== 'block') continue;
            const built = await build(db, method, type);
            if (!built.where.endsWith(' AND b1.block_index=?')) continue;
            const shapes = readerSql(built);
            const allOnAction = shapes.length > 0 && shapes.every((sql) => sql.includes(ACTION_BLOCK_ON));
            expect(allOnAction, `${method}: b1 is the action block, so b1.block_index=? scans`).to.equal(false);
        }
    });

    it('names only methods the route tables accept a block filter for', function () {
        const routed = new Set(PAIRS.filter(([, type]) => type === 'block').map(([method]) => method));
        const unrouted = [...lanes.ACTION_BLOCK_METHODS].filter((method) =>
            !routed.has(method) && method !== 'getCollectibles');
        expect(unrouted).to.deep.equal([]);
    });
});

describe('indexed lanes bind exactly their placeholders', function () {
    let db;
    beforeEach(() => { db = makeDb(); });

    it('binds the resolved id twice for the source lane, in the row and the count query', async function () {
        let checked = 0;
        for (const [method, type] of PAIRS) {
            const built = await build(db, method, type);
            if (!built.where.includes(lanes.ACTION_SOURCE_SQL)) continue;
            await lanes.resolveActionSource(db, built.config);
            const bound = listQueryArgs(db, built.config, built.args);
            expect(bound, method).to.deep.equal([ADDRESS_ID, ADDRESS_ID]);
            for (const sql of readerSql(built))
                expect(placeholders(sql), `${method} ${type}`).to.equal(bound.length);
            checked++;
        }
        expect(checked).to.be.greaterThan(30);
    });

    it('binds the block once for the block lane, in the row and the count query', async function () {
        let checked = 0;
        for (const [method, type] of PAIRS) {
            if (type !== 'block') continue;
            const built = await build(db, method, type);
            if (!built.where.endsWith(' AND a1.block_index=?')) continue;
            const bound = listQueryArgs(db, built.config, built.args);
            for (const sql of readerSql(built))
                expect(placeholders(sql), method).to.equal(bound.length);
            checked++;
        }
        expect(checked).to.be.greaterThan(25);
    });
});

// Indexed columns, per the indexer DDL, each id set member may filter on.
const INDEXED_FILTERS = new Set(['pa.source_id', 'pt.source_id', 'pd.get_address_id',
    'px.destination_id', 'px.get_address_id']);

describe('two-party address lane: shape and binds', function () {
    let db;
    beforeEach(() => { db = makeDb(); });

    it('filters every id set member on an indexed column and names the table its a3 join reads', async function () {
        for (const method of lanes.TWO_PARTY_ADDRESS_METHODS) {
            const idSet   = lanes.TWO_PARTY_BOUNDARY_SQL[method];
            const filters = [...idSet.matchAll(/WHERE ([\w.]+)(?:=\?| IS NULL AND ([\w.]+)=\?)/g)]
                .flatMap((m) => [m[1], m[2]].filter(Boolean));
            expect(filters.length, method).to.be.greaterThan(1);
            for (const column of filters) expect(INDEXED_FILTERS.has(column), `${method} ${column}`).to.equal(true);
            expect(idSet, method).to.match(/^ AND m\.action_index IN \(SELECT pu\.action_index FROM \(/);
            const built = await build(db, method, 'address');
            const a3 = /a3 ON \(a3\.id=m\.(\w+)\)/.exec(built.count)[1];
            expect(idSet, method).to.include(`px.${a3}=?`);
        }
    });

    it('binds the resolved id once per placeholder, in the row and the count query', async function () {
        for (const method of lanes.TWO_PARTY_ADDRESS_METHODS) {
            const built = await build(db, method, 'address');
            expect(built.where, method).to.include(lanes.TWO_PARTY_ADDRESS_SQL[method]);
            await lanes.resolveActionSource(db, built.config);
            const bound = listQueryArgs(db, built.config, built.args);
            expect(bound.length, method).to.equal(method === 'getDispenses' ? 4 : 6);
            expect(new Set(bound), method).to.deep.equal(new Set([ADDRESS_ID]));
            for (const sql of readerSql(built))
                expect(placeholders(sql), method).to.equal(bound.length);
        }
    });

    it('takes the action-level id set for the paging boundary, binding the id once per placeholder', async function () {
        for (const method of lanes.TWO_PARTY_ADDRESS_METHODS) {
            const config = makeConfig({ data: { method, type: 'address', search: 'ADDR' } });
            const { where, whereArgs } = await boundaryWhere(db, config);
            expect(where, method).to.equal(lanes.TWO_PARTY_BOUNDARY_SQL[method]);
            expect(whereArgs, method).to.deep.equal(new Array(placeholders(where)).fill(ADDRESS_ID));
        }
    });
});

// A Database whose density estimate answers `total` for every two-party method.
function makeDenseDb(total) {
    const db = makeDb();
    const lookup = db.doQuery;
    db.doQuery = async (config, sql, args) => {
        db.ran = (db.ran || []).concat([[sql, args]]);
        return Object.values(lanes.TWO_PARTY_DENSE_SQL).includes(sql) ? [{ total }] : lookup(config, sql, args);
    };
    return db;
}

describe('two-party address lane: the ordered-walk form for a dense address', function () {
    it('estimates on indexed columns only, each side capped by a bound LIMIT', function () {
        for (const method of lanes.TWO_PARTY_ADDRESS_METHODS) {
            const sql = lanes.TWO_PARTY_DENSE_SQL[method];
            expect(placeholders(sql), method).to.equal(4);
            expect(sql.match(/LIMIT \?/g).length, method).to.equal(2);
            const filters = [...sql.matchAll(/WHERE ([\w.]+)=\?/g)].map((m) => m[1]);
            expect(filters, method).to.have.length(2);
            for (const column of filters) expect(INDEXED_FILTERS.has(column), `${method} ${column}`).to.equal(true);
            expect(sql, method).to.not.match(/ORDER BY|OFFSET/);
        }
    });

    it('binds the threshold as the cap and keeps the id set below it', async function () {
        const db = makeDenseDb(lanes.DEFAULT_DENSE_ROWS - 1);
        const built = await build(db, 'getSends', 'address');
        await lanes.resolveActionSource(db, built.config);
        const estimate = db.ran.find(([sql]) => sql === lanes.TWO_PARTY_DENSE_SQL.getSends);
        expect(estimate[1]).to.deep.equal([ADDRESS_ID, lanes.DEFAULT_DENSE_ROWS, ADDRESS_ID, lanes.DEFAULT_DENSE_ROWS]);
        expect(lanes.laneStatement(built.config, built.query)).to.equal(built.query);
        expect(listQueryArgs(db, built.config, built.args)).to.have.length(6);
    });

    it('drops the id set and binds the per-row check alone at the threshold, in the row and the count query', async function () {
        const db = makeDenseDb(lanes.DEFAULT_DENSE_ROWS);
        for (const method of lanes.TWO_PARTY_ADDRESS_METHODS) {
            const built = await build(db, method, 'address');
            await lanes.resolveActionSource(db, built.config);
            const bound = listQueryArgs(db, built.config, built.args);
            expect(bound, method).to.deep.equal(new Array(method === 'getDispenses' ? 2 : 3).fill(ADDRESS_ID));
            for (const sql of readerSql(built)) {
                const walk = lanes.laneStatement(built.config, sql);
                expect(walk, method).to.not.include(lanes.TWO_PARTY_BOUNDARY_SQL[method]);
                expect(walk, method).to.include(lanes.TWO_PARTY_ROW_SQL[method]);
                expect(placeholders(walk), method).to.equal(bound.length);
            }
        }
    });

    it('skips the estimate for an address the index does not know', async function () {
        const db = makeDenseDb(lanes.DEFAULT_DENSE_ROWS);
        db.ran = [];
        db.getAddressId = async () => null;
        const built = await build(db, 'getMints', 'address');
        await lanes.resolveActionSource(db, built.config);
        expect(db.ran.map(([sql]) => sql)).to.not.include(lanes.TWO_PARTY_DENSE_SQL.getMints);
        expect(listQueryArgs(db, built.config, built.args)).to.deep.equal(new Array(6).fill(null));
    });

    it('never estimates for a single-party source lane', async function () {
        const db = makeDenseDb(lanes.DEFAULT_DENSE_ROWS);
        const built = await build(db, 'getSends', 'source');
        await lanes.resolveActionSource(db, built.config);
        expect(db.ran.map(([sql]) => sql)).to.not.include(lanes.TWO_PARTY_DENSE_SQL.getSends);
        expect(listQueryArgs(db, built.config, built.args)).to.deep.equal([ADDRESS_ID, ADDRESS_ID]);
    });
});

describe('explorer paging boundaries take the same indexed predicates', function () {
    let db;
    beforeEach(() => { db = makeDb(); });

    it('filters a single-party address boundary on the action source, binding the id twice', async function () {
        const config = makeConfig({ data: { method: 'getIssues', type: 'address', search: 'ADDR' } });
        const { where, whereArgs } = await boundaryWhere(db, config);
        expect(where).to.equal(lanes.ACTION_SOURCE_SQL);
        expect(whereArgs).to.deep.equal([ADDRESS_ID, ADDRESS_ID]);
    });

    it('filters a block boundary on the action block, and the blocks listing on b1', async function () {
        const issues = await boundaryWhere(db, makeConfig({ data: { method: 'getIssues', type: 'block', search: '5' } }));
        expect(issues.where).to.equal(' AND a1.block_index=?');
        const blocks = await boundaryWhere(db, makeConfig({ data: { method: 'getBlocks', type: 'block', search: '5' } }));
        expect(blocks.where).to.equal(' AND b1.block_index=?');
    });
});
