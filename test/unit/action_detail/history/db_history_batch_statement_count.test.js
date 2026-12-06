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
 * Statement-count coverage for the action history route.
 */

'use strict';

const proxyquire = require('proxyquire');
const { expect } = require('chai');
const Utility = require('../../../../src/lib/utility.js');
const actionDetail = require('../../../../src/action-detail');
const { ACTION_TYPES } = actionDetail;
const { createConfigInfoStub } = require('../../../fixtures/mock-config.js');

const Database = proxyquire('../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../src/db/connection.js', {
        mariadb: { createPool: () => ({}) }
    })
});

const configInfo = createConfigInfoStub();
const util = new Utility(configInfo);
const MIXED_TYPES = ['DISPENSER', 'ORDER', 'SWAP', 'SEND', 'MINT'];
const TIP_READER_TYPES = new Set(['DISPENSER', 'ORDER', 'SWAP']);

function historyConfig(limit){
    return {
        coin: 'DANK',
        type: 'api',
        data: {
            type: 'recent',
            search: 'feed',
            query: {},
            offset: false,
            sql: { order: 'DESC', limit, apiOffset: 0, where: { data: '1=1' } }
        }
    };
}

function routeFixture(size, bulkReads = true){
    const db = new Database({ configInfo, util });
    const rows = Array.from({ length: size }, (_, offset) => ({
        action_index: offset + 1,
        action: MIXED_TYPES[offset % MIXED_TYPES.length],
        block_index: 100,
        timestamp: 200,
        tx_hash: 'tx-' + (offset + 1),
        tx_index: offset + 1,
        parent_batch_action_index: null
    }));
    const byIndex = new Map(rows.map((row) => [row.action_index, row]));
    const tipResults = [];
    let statements = 0;
    db.buildActionPreload = async (config, indexes) => ({
        indexes: new Set(indexes.map(Number)),
        types: new Map(indexes.map((index) => [Number(index), byIndex.get(Number(index)).action]))
    });
    db.getActionData = async function (config, actionIndex) {
        const source = byIndex.get(Number(actionIndex));
        const slot = MIXED_TYPES.indexOf(source.action);
        if(TIP_READER_TYPES.has(source.action)){
            const tip = await this.doQuery(config,
                'SELECT block_time FROM blocks ORDER BY block_index DESC LIMIT 1', []);
            tipResults.push(tip);
        }
        const detail = await this.doQuery(config,
            `SELECT d.action_index FROM route_detail_${slot} d WHERE d.action_index=?`,
            [actionIndex]);
        return { action: source.action, status: 'valid', action_index: detail[0].action_index };
    };
    if(!bulkReads){
        const summary = db.getActionSummaryData;
        db.getActionSummaryData = function (config, history) {
            return summary.call(this, config, history);
        };
    }
    db.doQuery = async (config, query, args = []) => {
        statements++;
        if(query.includes('count(*) as count')) return [{ count: size }];
        if(query.includes('SELECT STRAIGHT_JOIN'))
            return rows.map((row) => ({ action_index: row.action_index }));
        if(query.includes('parent_batch_action_index')) return rows.map((row) => ({ ...row }));
        if(query.includes('_action_batch_index'))
            return args.map((index) => ({ _action_batch_index: index, action_index: index }));
        if(query.includes('SELECT block_time FROM blocks'))
            return [{ block_time: 200, digest: Buffer.from('tip-digest') }];
        if(query.includes('route_detail_')) return [{ action_index: args[0] }];
        throw new Error('unexpected history statement: ' + query);
    };
    return { db, statements: () => statements, tipResults };
}

async function measureRoute(size, bulkReads){
    const fixture = routeFixture(size, bulkReads);
    const [rows, total] = await fixture.db.getHistoryData(historyConfig(size));
    expect(rows).to.have.length(size);
    expect(total).to.equal(size);
    return fixture.statements();
}

describe('history route handler batching', function () {
    it('keeps the statement count constant at 5 and 50 mixed actions', async function () {
        const control = [];
        const fixed = [];
        for(const size of [5, 50]) control.push(await measureRoute(size, false));
        for(const size of [5, 50]) fixed.push(await measureRoute(size, true));
        expect(control).to.deep.equal([11, 83]);
        expect(fixed).to.deep.equal([9, 9]);
    });

    it('returns a separate clone of one identical statement result to every caller', async function () {
        const fixture = routeFixture(5, true);
        await fixture.db.getHistoryData(historyConfig(5));
        expect(fixture.tipResults).to.have.length(3);
        expect(new Set(fixture.tipResults).size).to.equal(3);
        expect(new Set(fixture.tipResults.map((rows) => rows[0])).size).to.equal(3);
        expect(fixture.tipResults.every((rows) => Buffer.isBuffer(rows[0].digest))).to.equal(true);
    });

    it('keeps unsafe ordered statements on their original single-call path', async function () {
        const statements = [
            'SELECT action_index FROM details WHERE action_index=? GROUP BY action_index ORDER BY action_index',
            'SELECT action_index FROM details WHERE action_index=? HAVING action_index > 0 ORDER BY action_index',
            'SELECT action_index FROM details WHERE action_index=? UNION SELECT 0 ORDER BY action_index',
            'SELECT action_index FROM details WHERE action_index=? ORDER BY action_index LIMIT 2'
        ];
        for(const statement of statements){
            const db = new Database({ configInfo, util });
            const seen = [];
            db.buildActionPreload = async (_config, indexes) => ({
                indexes: new Set(indexes.map(Number)),
                types: new Map(indexes.map((index) => [Number(index), 'SEND']))
            });
            db.getActionData = async function (config, actionIndex) {
                const rows = await this.doQuery(config, statement, [actionIndex]);
                return { action: 'SEND', status: 'valid', action_index: rows[0].action_index };
            };
            db.doQuery = async (_config, sql, args) => {
                seen.push(String(sql));
                return [{ action_index: args[0] }];
            };
            await db.getActionDataBatch({ coin: 'DANK' }, [1, 2], { bulkReads: true });
            expect(seen, statement).to.deep.equal([statement, statement]);
        }
    });

    it('starts every post-metadata preload leg before one can finish', async function () {
        const db = new Database({ configInfo, util });
        const originalEffects = actionDetail.prefetchLedgerEffects;
        const started = [];
        let release;
        const gate = new Promise((resolve) => { release = resolve; });
        const leg = (name, value) => async () => {
            started.push(name);
            await gate;
            return value;
        };
        db.getActionMetaBatch = async () => new Map([[1, {
            type: ACTION_TYPES[0], tx_index: 1, tx_hash: 'tx-1'
        }]]);
        actionDetail.prefetchLedgerEffects = leg('effects', {});
        db.getActionFeeDataBatch = leg('fees', new Map());
        db.getTransactionDataBatch = leg('transactions', new Map());
        db.getEmissionProvenanceBatch = leg('emitted', new Map());

        let preload;
        try {
            preload = db.buildActionPreload({ coin: 'DANK' }, [1]);
            await new Promise((resolve) => setImmediate(resolve));
            expect(started.slice().sort()).to.deep.equal([
                'effects', 'emitted', 'fees', 'transactions'
            ]);
            release();
            await preload;
        } finally {
            release();
            actionDetail.prefetchLedgerEffects = originalEffects;
            await preload;
        }
    });
});
