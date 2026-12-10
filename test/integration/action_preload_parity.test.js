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
 * Golden-parity coverage for the page-level shared-leg prefetch.
 *
 * getActionDataBatch used to overlap up to BATCH_CONCURRENCY unmodified
 * getActionData calls, so a page's DB work stayed O(actions x queries): every
 * index ran its own action-type, three ledger-effect, fee and transaction
 * queries. It now prefetches those legs ONCE for the page (buildActionPreload)
 * and threads them in, leaving only the per-handler detail queries per index.
 *
 * This file is the evidence that the rewrite is payload-neutral, and it is
 * deliberately mock-free: the sibling unit suite
 * (db.action-summary-batch-parity.test.js) stubs getActionData itself, so a
 * green there says nothing about getActionData's INTERNALS, which is exactly
 * what changed. Here the real methods run against the real seeded MariaDB and
 * the two paths are compared byte for byte:
 *
 *   baseline  - getActionData(config, idx) per index, cold cache, no preload
 *   batched   - getActionDataBatch(config, [all indexes]), cold cache
 *
 * It also pins the point of the change: a counting wrapper over doQuery proves
 * the page's shared-leg query count stopped scaling with the row count.
 *
 * Requires the integration MariaDB on 127.0.0.1:3307
 * (npm run test:integration:up).
 */

'use strict';

const { expect } = require('chai');
const db = require('./helpers/db-setup');
const { createApp } = require('./helpers/app-setup');
const { skipOrFail } = require('../helpers/sibling_checkout');
const fixture = require('./action_preload_parity.test/support/fixture.js');
const {
    ACTION_TYPES,
    ACTION_INDEXES,
    STATEMENT_INDEXES,
    handlerIndexes,
    batchChildren,
    EXTRA_CREDITS,
    EXTRA_DEBITS,
    EXTRA_ESCROWS,
    EXTRA_FEES,
    cfg,
    configureFixture,
    indexerSqlDirectory,
    recreateOwnedHandlerTables,
    seedEveryHandlerType,
    seedStatementCountActions,
    seedOrderedHandlerChildren
} = fixture;

let explorer, configInfo, database, util;
let baseline = new Map();
let batched = new Map();
let bulkRead = new Map();
let handlerBaseline = new Map();
let handlerBulkRead = new Map();
let fixtureStarted = false;

configureFixture(db, __dirname);

before(async function () {
    this.timeout(30000);
    const indexerSql = indexerSqlDirectory();
    if(!indexerSql.usable)
        return skipOrFail(this, indexerSql, 'action preload real-handler parity');
    await db.setupDatabase();
    fixtureStarted = true;
    await recreateOwnedHandlerTables(indexerSql.path);
    await db.query(EXTRA_CREDITS);
    await db.query(EXTRA_DEBITS);
    await db.query(EXTRA_ESCROWS);
    await db.query(EXTRA_FEES);
    await seedEveryHandlerType();
    await seedStatementCountActions();
    await seedOrderedHandlerChildren();
    ({ explorer, configInfo } = await createApp());
    database = explorer.db;
    util     = database.util;
});

after(async function () {
    this.timeout(10000);
    if(fixtureStarted) await db.teardownDatabase();
});

function registerPayloadIdentityTests() {
    it('resolves every seeded action through the batch path', function () {
        expect(batched.size).to.equal(ACTION_INDEXES.length);
        for (const idx of ACTION_INDEXES)
            expect(batched.has(idx), 'missing action_index ' + idx).to.be.true;
    });

    it('emits byte-identical payloads for every action, key order included', function () {
        for (const idx of ACTION_INDEXES) {
            const a = util.jsonStringify(baseline.get(idx));
            const b = util.jsonStringify(batched.get(idx));
            expect(b, 'payload drift at action_index ' + idx).to.equal(a);
        }
    });

    it('keeps the bulk-read payload byte-identical for every seeded action', function () {
        for(const idx of ACTION_INDEXES)
            expect(util.jsonStringify(bulkRead.get(idx)), 'bulk payload drift at action_index ' + idx)
                .to.equal(util.jsonStringify(baseline.get(idx)));
    });

}

function registerPayloadDetailTests() {
    it('preserves per-index ledger-effect row ORDER, not just row membership', function () {
        // Membership-only equality would pass a grouping bug that reordered rows,
        // so assert the ordered projection of each effect array explicitly.
        const seen = { credits: 0, debits: 0, escrows: 0 };
        for (const idx of ACTION_INDEXES) {
            for (const key of ['credits', 'debits', 'escrows']) {
                const before = baseline.get(idx)[key];
                const after  = batched.get(idx)[key];
                if (before === null) {
                    expect(after, key + ' appeared at action_index ' + idx).to.equal(null);
                    continue;
                }
                seen[key] += before.length;
                expect(after.length, key + ' length at action_index ' + idx).to.equal(before.length);
                for (let i = 0; i < before.length; i++) {
                    expect(Object.keys(after[i]), key + ' key order at ' + idx + '#' + i)
                        .to.deep.equal(Object.keys(before[i]));
                    expect(util.jsonStringify(after[i]), key + ' row ' + i + ' at action_index ' + idx)
                        .to.equal(util.jsonStringify(before[i]));
                }
            }
        }
        // The fixture must actually exercise multi-row groups, or this test is vacuous.
        expect(seen.credits, 'fixture seeded too few credits').to.be.greaterThan(8);
        expect(seen.debits,  'fixture seeded too few debits').to.be.greaterThan(8);
        expect(seen.escrows, 'fixture seeded too few escrows').to.be.greaterThan(4);
    });

    it('carries the fee row through the preload unchanged', function () {
        let withFee = 0;
        for (const idx of ACTION_INDEXES) {
            const before = baseline.get(idx).fee;
            const after  = batched.get(idx).fee;
            expect(util.jsonStringify(after), 'fee drift at action_index ' + idx)
                .to.equal(util.jsonStringify(before));
            if (before !== null && before !== undefined) withFee++;
        }
        expect(withFee, 'fixture seeded no fee rows').to.be.greaterThan(0);
    });
}

function registerQueryCountTest() {
    it('stops scaling the shared-leg query count with the page size', async function () {
        // The finding is about total DB work, so measure it, and measure it against a
        // control that REPRODUCES the original failure: without a control, a green
        // number here only certifies that the harness never entered the path.
        // buildActionPreload returning null is exactly the pre-change code (every
        // preload read in getActionData falls back to its single-index query).
        const realQuery   = database.doQuery.bind(database);
        const realPreload = database.buildActionPreload.bind(database);
        let count = 0;
        database.doQuery = async function (...args) { count++; return realQuery(...args); };

        const countPage = async (indexes) => {
            database._actionDataCache.clear();
            count = 0;
            await database.getActionDataBatch(cfg(), indexes.slice());
            return count;
        };

        try {
            // Control: the fan-out this finding filed.
            database.buildActionPreload = async () => null;
            const controlPage = await countPage(ACTION_INDEXES);
            const controlOne  = await countPage([ACTION_INDEXES[0]]);
            const controlPer  = (controlPage - controlOne) / (ACTION_INDEXES.length - 1);

            // Fixed: the same page through the real preload.
            database.buildActionPreload = realPreload;
            const fixedPage = await countPage(ACTION_INDEXES);
            const fixedOne  = await countPage([ACTION_INDEXES[0]]);
            const fixedPer  = (fixedPage - fixedOne) / (ACTION_INDEXES.length - 1);

            // The control must show the filed behaviour, or this test proves nothing.
            expect(controlPer, 'control did not reproduce the per-action fan-out')
                .to.be.greaterThan(3);
            // Each action carried its own type + up to 3 effect + fee + tx queries.
            expect(controlPage, 'control page query count too low to be the filed path')
                .to.be.greaterThan(90);

            // Fixed: the shared legs are 6 for the WHOLE page, so what still scales is
            // only the per-handler detail queries.
            expect(fixedPer, 'shared legs still fan out per action').to.be.lessThan(3);
            expect(fixedPage, 'page still runs O(actions x queries)').to.be.lessThan(controlPage / 2);
        } finally {
            database.doQuery            = realQuery;
            database.buildActionPreload = realPreload;
            database._actionDataCache.clear();
        }
    });
}

describe('getActionData page preload: golden parity', function () {
    this.timeout(60000);

    before(async function () {
        // Baseline: the pre-change path, one cold getActionData per index with no
        // preload argument at all.
        database._actionDataCache.clear();
        for (const idx of ACTION_INDEXES) {
            database._actionDataCache.clear();
            baseline.set(idx, await database.getActionData(cfg(), idx));
        }
        // Batched: the page path, cold cache, preload built for the whole set.
        database._actionDataCache.clear();
        batched = await database.getActionDataBatch(cfg(), ACTION_INDEXES.slice());
        database._actionDataCache.clear();
        bulkRead = await database.getActionDataBatch(cfg(), ACTION_INDEXES.slice(), { bulkReads: true });
        database._actionDataCache.clear();
    });

    registerPayloadIdentityTests();
    registerPayloadDetailTests();
    registerQueryCountTest();
});

function registerHandlerParityTests(){
    it('executes every registered handler and preserves its payload bytes', function () {
        expect(handlerIndexes.size).to.equal(ACTION_TYPES.length);
        for(const type of ACTION_TYPES){
            for(const idx of handlerIndexes.get(type))
                expect(util.jsonStringify(handlerBulkRead.get(idx)), type + ' at action_index ' + idx)
                    .to.equal(util.jsonStringify(handlerBaseline.get(idx)));
        }
    });

    it('preserves ordered EXECUTE emissions and BATCH children', function () {
        for(const idx of handlerIndexes.get('EXECUTE') || []){
            expect(handlerBaseline.get(idx).emissions.map((row) => Number(row.position))).to.deep.equal([0, 1, 2]);
            expect(handlerBulkRead.get(idx).emissions.map((row) => Number(row.position))).to.deep.equal([0, 1, 2]);
        }
        for(const idx of handlerIndexes.get('BATCH') || []){
            const expected = handlerBaseline.get(idx).actions.map((row) => Number(row.action_index));
            const actual = handlerBulkRead.get(idx).actions.map((row) => Number(row.action_index));
            expect(expected).to.deep.equal(batchChildren.get(idx));
            expect(actual).to.deep.equal(expected);
        }
    });

    it('preserves ordered LIST metadata and owner transfers', function () {
        for(const idx of handlerIndexes.get('LIST') || []){
            const expected = handlerBaseline.get(idx);
            const actual = handlerBulkRead.get(idx);
            expect(expected.name).to.equal('late');
            expect(expected.state.owner).to.equal('bcrt1qqvpsxqcrqvpsxqcrqvpsxqcrqvpsxqcruj60yu');
            expect(actual.name).to.equal(expected.name);
            expect(actual.description).to.equal(expected.description);
            expect(actual.state.owner).to.equal(expected.state.owner);
        }
    });

    it('keeps real mixed-handler statements flat at 5 and 50 actions', async function () {
        const realQuery = database.doQuery.bind(database);
        const counts = [];
        let count = 0;
        database.doQuery = async function (...args) {
            count++;
            return realQuery(...args);
        };
        try {
            for(const size of [5, 50]){
                database._actionDataCache.clear();
                database.schemaTableMemo = {};
                database.schemaColumnMemo = {};
                count = 0;
                await database.getActionDataBatch(cfg(), STATEMENT_INDEXES.slice(0, size), { bulkReads: true });
                counts.push(count);
            }
        } finally {
            database.doQuery = realQuery;
            database._actionDataCache.clear();
        }
        expect(counts).to.deep.equal([25, 25]);
    });
}

describe('getActionData bulk reads: real handler SQL parity', function () {
    this.timeout(120000);

    before(async function () {
        const indexes = ACTION_TYPES.flatMap((type) => handlerIndexes.get(type));
        for(const idx of indexes){
            database._actionDataCache.clear();
            handlerBaseline.set(idx, await database.getActionData(cfg(), idx));
        }
        database._actionDataCache.clear();
        handlerBulkRead = await database.getActionDataBatch(cfg(), indexes, { bulkReads: true });
        database._actionDataCache.clear();
    });

    registerHandlerParityTests();
});
