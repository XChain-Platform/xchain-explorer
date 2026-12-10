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
 * Payload-parity coverage for the getActionSummaryData N+1 fix.
 *
 * getActionSummaryData used to enrich each history row with a strictly-serial
 * `await getActionData(...)` per row. It now pre-resolves the DISTINCT action_index
 * set via getActionDataBatch() (bounded concurrency over the SAME getActionData) and
 * reads each row's info from a Map. Because the enrichment source is unchanged, the
 * emitted rows must be byte-for-byte identical to the old per-row path.
 *
 * These tests pin that: a faithful copy of the OLD per-row loop (`oldPath`) is run
 * against the same stubbed getActionData and its output is compared, deep-equal,
 * against the real (new, batched) getActionSummaryData across representative action
 * types (SEND with sends[0] + status fallback, a direct-field type, and a duplicate
 * action_index on the page).
 */

'use strict';

const { expect } = require('chai');
const {
    ACTION_TYPES,
    util,
    mockExplorer,
    Database,
    oldPath,
    fixtureFor,
    makeDb,
    rows
} = require('./db_action_summary_batch_parity.test/support/fixture.js');

describe('getActionSummaryData: batched fetch is byte-equal to the old per-row path', function () {

    it('produces identical enriched rows (status + details) across action types', async function () {
        const db = makeDb();

        const expected = oldPath(rows(), (idx) => fixtureFor(idx));
        const actual   = await db.getActionSummaryData({ coin: 'DANK' }, rows());

        expect(actual).to.deep.equal(expected);
    });

    it('carries the BET_EXPIRE, ROLLCALL, XBRIDGE and COINPAY_EXPIRE key fields identically', async function () {
        const db = makeDb();
        const systemRows = () => [
            { action_index: 4, action: 'BET_EXPIRE' },
            { action_index: 5, action: 'ROLLCALL' },
            { action_index: 6, action: 'XBRIDGE' },
            { action_index: 7, action: 'COINPAY_EXPIRE' }
        ];

        const expected = oldPath(systemRows(), (idx) => fixtureFor(idx));
        const actual   = await db.getActionSummaryData({ coin: 'DANK' }, systemRows());

        expect(actual).to.deep.equal(expected);
        expect(actual[0].details).to.include({
            feed_action_index: 1193, tick: 'DANK', refund_count: 2, refund_amount: '15.5'
        });
        expect(actual[1].details).to.include({ epoch_height: 4200 });
        expect(actual[1].details).not.to.have.any.keys('publisher', 'signers');
        expect(actual[2].details).to.include({
            action_format: 0, tick: 'DANK', dest_chain: 'DOGE',
            dest_address: 'addrD', bridge_kind: null, transfer_id: null
        });
        expect(actual[2].details).not.to.have.key('memo');
        expect(actual[3].details).to.include({ obligation_action_index: 77 });
    });

});

describe('getActionSummaryData: batched fetch is byte-equal to the old per-row path', function () {
    it('fetches each distinct action_index exactly once', async function () {
        const db = makeDb();
        const calls = [];
        db.getActionData = async (config, action_index) => {
            calls.push(Number(action_index));
            return fixtureFor(action_index);
        };

        await db.getActionSummaryData({ coin: 'DANK' }, rows());

        // Page has indexes [1,2,3,1] -> distinct fetch set {1,2,3}, one call each.
        expect(calls.slice().sort()).to.deep.equal([1, 2, 3]);
    });

    it('returns the same bulk details when a caller requests them', async function () {
        const db = makeDb();
        const input = rows();

        const bundle = await db.getActionSummaryData({ coin: 'DANK' }, input, true);

        expect(bundle.actions).to.equal(input);
        expect(bundle.actionData.get(1)).to.deep.equal(fixtureFor(1));
        expect(bundle.actionData.get(2)).to.deep.equal(fixtureFor(2));
        expect(bundle.actionData.size).to.equal(3);
    });

    it('preserves per-row info for duplicate action_index rows', async function () {
        const db = makeDb();
        const out = await db.getActionSummaryData({ coin: 'DANK' }, rows());
        // Rows 0 and 3 share action_index 1 -> identical enriched output.
        expect(out[0].details).to.deep.equal(out[3].details);
        expect(out[0].status).to.equal(out[3].status);
        expect(out[0].status).to.equal('valid'); // sends[0].status fallback
    });
});

function bulkDb(){
    const db = makeDb();
    let statements = 0;
    let queries = [];
    db.buildActionPreload = async () => null;
    db.doQuery = async (config, query, args) => {
        statements++;
        queries.push(query);
        if(query.includes('_action_batch_index'))
            return args.map((action_index) => ({ _action_batch_index: action_index, action_index }));
        if(query.includes('_action_batch_key')){
            const rows = [];
            for(let i = 0; i < args.length; i += 2)
                rows.push({ _action_batch_key: args[i], action_index: args[i + 1] });
            return rows;
        }
        return [{ action_index: args[0] }];
    };
    db.getActionData = async function (config, actionIndex) {
        const found = await this.doQuery(config,
            `SELECT a.action_index FROM actions a
             WHERE (a.status_index IS NULL OR a.status_index=(
                SELECT MAX(s.action_index) FROM statuses s WHERE s.parent_index=a.action_index
             )) AND a.action_index=? LIMIT 1`, [actionIndex]);
        return fixtureFor(found[0].action_index);
    };
    return {
        db,
        count: () => statements,
        queries: () => queries,
        reset: () => { statements = 0; queries = []; }
    };
}


describe('getActionDataBatch: bulk statement coalescing', function () {
    it('uses one statement and preserves payloads at page sizes 5 and 50', async function () {
        const fixture = bulkDb();
        for(const size of [5, 50]){
            fixture.db._actionDataCache.clear();
            fixture.reset();
            const indexes = Array.from({ length: size }, (_, i) => i + 1);
            await fixture.db.getActionDataBatch({ coin: 'DANK' }, indexes);
            expect(fixture.count(), 'control statements at page size ' + size).to.equal(size);
            fixture.db._actionDataCache.clear();
            fixture.reset();
            const out = await fixture.db.getActionDataBatch({ coin: 'DANK' }, indexes, { bulkReads: true });
            expect(fixture.count(), 'statements at page size ' + size).to.equal(1);
            expect(fixture.queries()[0]).to.include('_action_batch_index');
            expect(fixture.queries()[0]).to.include('a.action_index IN (');
            for(const index of indexes)
                expect(out.get(index), 'payload at action_index ' + index).to.deep.equal(fixtureFor(index));
        }
    });

});

describe('getActionDataBatch: bulk statement coalescing', function () {
    it('retains LIMIT 1 as one delivered row per action', async function () {
        const db = makeDb();
        db.buildActionPreload = async () => null;
        db.doQuery = async (config, query, args) => {
            expect(query).to.include('d.action_index IN (?,?)');
            expect(query).not.to.match(/LIMIT\s+1/i);
            return [
                { _action_batch_index: args[0], action_index: args[0], marker: 'first-' + args[0] },
                { _action_batch_index: args[0], action_index: args[0], marker: 'extra-' + args[0] },
                { _action_batch_index: args[1], action_index: args[1], marker: 'first-' + args[1] },
                { _action_batch_index: args[1], action_index: args[1], marker: 'extra-' + args[1] }
            ];
        };
        db.getActionData = async function (config, actionIndex) {
            const rows = await this.doQuery(config,
                'SELECT d.action_index, d.marker FROM detail_rows d WHERE d.action_index=? LIMIT 1',
                [actionIndex]);
            return { rows };
        };

        const out = await db.getActionDataBatch({ coin: 'DANK' }, [41, 42], { bulkReads: true });
        expect(out.get(41).rows).to.deep.equal([{ action_index: 41, marker: 'first-41' }]);
        expect(out.get(42).rows).to.deep.equal([{ action_index: 42, marker: 'first-42' }]);
    });

});

describe('getActionDataBatch: bulk statement coalescing', function () {
    it('keeps multi-argument ORDER BY at top level and groups by caller first', async function () {
        const db = makeDb();
        db.buildActionPreload = async () => null;
        let seenQuery;
        let seenArgs;
        db.doQuery = async (config, query, args) => {
            seenQuery = query;
            seenArgs = args;
            return [
                { _action_batch_key: 1, action_index: 11, marker: 'a' },
                { _action_batch_key: 1, action_index: 19, marker: 'b' },
                { _action_batch_key: 2, action_index: 12, marker: 'c' },
                { _action_batch_key: 2, action_index: 20, marker: 'd' }
            ];
        };
        db.getActionData = async function (config, actionIndex) {
            const rows = await this.doQuery(config,
                `SELECT m.action_index, m.marker
                 FROM match_rows m
                 WHERE (m.give_action_index=? OR m.get_action_index=?)
                 ORDER BY m.action_index ASC`, [actionIndex, actionIndex]);
            return { rows };
        };

        const out = await db.getActionDataBatch({ coin: 'DANK' }, [7, 8], { bulkReads: true });
        expect(seenQuery).to.include('_action_batch_args._action_batch_key AS _action_batch_key');
        expect(seenQuery).to.include('FROM (SELECT ? AS _action_batch_key, ? AS _arg1, ? AS _arg2');
        expect(seenQuery).to.match(/ORDER BY\s+_action_batch_key,\s+m\.action_index ASC/);
        expect(seenQuery).not.to.include('q.* FROM (');
        expect(seenArgs).to.deep.equal([1, 7, 7, 2, 8, 8]);
        expect(out.get(7).rows.map((row) => row.action_index)).to.deep.equal([11, 19]);
        expect(out.get(8).rows.map((row) => row.action_index)).to.deep.equal([12, 20]);
    });

});

describe('getActionDataBatch: bulk statement coalescing', function () {
    it('prefixes a one-argument ordered read with its projected batch key', async function () {
        const db = makeDb();
        db.buildActionPreload = async () => null;
        let seenQuery;
        db.doQuery = async (config, query, args) => {
            seenQuery = query;
            return [
                { _action_batch_index: args[0], position: 0, emitted_action: 'MINT' },
                { _action_batch_index: args[0], position: 1, emitted_action: 'SEND' },
                { _action_batch_index: args[1], position: 0, emitted_action: 'DESTROY' }
            ];
        };
        db.getActionData = async function (config, actionIndex) {
            const emissions = await this.doQuery(config,
                `SELECT position, emitted_action
                 FROM contract_emissions
                 WHERE execution_index=?
                 ORDER BY position ASC`, [actionIndex]);
            return { emissions };
        };

        const out = await db.getActionDataBatch({ coin: 'DANK' }, [90, 91], { bulkReads: true });
        expect(seenQuery).to.include('execution_index IN (?,?)');
        expect(seenQuery).to.match(/ORDER BY\s+_action_batch_index,\s+position ASC/);
        expect(out.get(90).emissions.map((row) => row.position)).to.deep.equal([0, 1]);
        expect(out.get(91).emissions.map((row) => row.position)).to.deep.equal([0]);
    });

});

describe('getActionDataBatch: bulk statement coalescing', function () {
    it('settles each waiter once when cloning fails partway through a duplicate group', async function () {
        const db = makeDb();
        db.buildActionPreload = async (_config, indexes) => ({
            indexes: new Set(indexes.map(Number)),
            types: new Map(indexes.map((index) => [Number(index), 'SEND']))
        });
        let clone = 0;
        db.doQuery = async (_config, query, args) => {
            if(query.includes('shared_tip')){
                const row = {};
                Object.defineProperty(row, 'payload', {
                    enumerable: true,
                    get: () => (++clone === 1 ? Buffer.from('tip') : () => 'uncloneable')
                });
                return [row];
            }
            if(query.includes('_action_batch_index'))
                return args.map((index) => ({ _action_batch_index: index, action_index: index }));
            throw new Error('unexpected batch statement: ' + query);
        };
        db.getActionData = async function (config, actionIndex) {
            try {
                const rows = await this.doQuery(config, 'SELECT payload FROM shared_tip', []);
                return { path: 'direct', payload: rows[0].payload };
            } catch(error){
                const rows = await this.doQuery(config,
                    'SELECT action_index FROM recovery WHERE action_index=?', [actionIndex]);
                return { path: 'recovered', action_index: rows[0].action_index };
            }
        };

        const out = await db.getActionDataBatch(
            { coin: 'DANK' }, [1, 2, 3], { bulkReads: true }
        );

        expect(Buffer.isBuffer(out.get(1).payload)).to.equal(true);
        expect(out.get(2)).to.deep.equal({ path: 'recovered', action_index: 2 });
        expect(out.get(3)).to.deep.equal({ path: 'recovered', action_index: 3 });
    });

});

describe('getActionDataBatch: bulk statement coalescing', function () {
    it('matches the per-action payload for every registered action type', async function () {
        const db = new Database(mockExplorer);
        const entries = ACTION_TYPES.flatMap((type, slot) => [
            { action_index: slot * 2 + 1, type, slot },
            { action_index: slot * 2 + 2, type, slot }
        ]);
        const byIndex = new Map(entries.map((entry) => [entry.action_index, entry]));
        let statements = 0;
        db.buildActionPreload = async (config, indexes) => ({
            indexes: new Set(indexes.map(Number)),
            types: new Map(indexes.map((index) => [Number(index), byIndex.get(Number(index)).type]))
        });
        db.doQuery = async (config, query, args) => {
            statements++;
            const indexes = query.includes('_action_batch_index') ? args : [args[0]];
            return indexes.map((index) => ({
                ...(query.includes('_action_batch_index') ? { _action_batch_index: index } : {}),
                action_index: index,
                marker: 'row-' + index
            }));
        };
        db.getActionData = async function (config, actionIndex) {
            const entry = byIndex.get(Number(actionIndex));
            const rows = await this.doQuery(config,
                `SELECT d.action_index, d.marker FROM fixture_${entry.slot} d WHERE d.action_index=?`,
                [actionIndex]);
            return { action: entry.type, status: 'valid', row: rows[0], nested: { slot: entry.slot } };
        };

        const expected = new Map();
        for(const entry of entries)
            expected.set(entry.action_index, await db.getActionData({ coin: 'DANK' }, entry.action_index));
        expect(statements).to.equal(entries.length);
        statements = 0;
        const actual = await db.getActionDataBatch(
            { coin: 'DANK' }, entries.map((entry) => entry.action_index), { bulkReads: true }
        );

        expect(statements).to.equal(ACTION_TYPES.length);
        for(const entry of entries)
            expect(util.jsonStringify(actual.get(entry.action_index)), entry.type)
                .to.equal(util.jsonStringify(expected.get(entry.action_index)));
    });
});
