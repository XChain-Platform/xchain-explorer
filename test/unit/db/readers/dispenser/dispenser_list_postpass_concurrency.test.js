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
 * Bound the bulk reads that shape /dispensers without row-count fan-out.
 *********************************************************************/

'use strict';

const proxyquire = require('proxyquire');
const { expect } = require('chai');
const Utility = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

const TIP = 2000000;

function dispenserRows(size){
    return Array.from({ length: size }, (unused, index) => ({
        action: 'DISPENSER', action_index: index + 1, status: 'valid', give_coin: 'BTC',
        give_tick: 'TOKEN', give_amount: '10', give_escrow: '100', get_coin: 'BTC',
        get_amount: '1', fiat_code: 'USD', oracle_address: 'oracle'
    }));
}

function queryResult(sql, rows){
    if(/count\(\*\)/i.test(sql)) return [{ total: rows.length }];
    if(/a5\.address as oracle_address/i.test(sql)) return rows;
    if(/FROM\s+dispenser_statuses/i.test(sql))
        return rows.map((row) => ({ dispenser_action_index: row.action_index,
            action_index: row.action_index, status: 'open' }));
    if(/FROM\s+dispenser_edits/i.test(sql) || /FROM\s+dispenses/i.test(sql)) return [];
    if(/g\.tick_id AS give_token/i.test(sql))
        return rows.map((row) => ({ action_index: row.action_index, expiration: TIP + 500,
            get_address_id: 7, give_token: 3 }));
    if(/FROM\s+dispensers\s+d/i.test(sql))
        return rows.map((row) => ({ action_index: row.action_index, give_escrow: row.give_escrow }));
    if(/FROM\s+blocks/i.test(sql)) return [{ block_time: TIP }];
    if(/FROM\s+price_snapshots/i.test(sql))
        return [{ coin_pair: 'BTC/USD', price: '1', block_timestamp: TIP - 100 }];
    if(/FROM\s+oracle_prices/i.test(sql))
        return [{ source_address: 'oracle', coin: 'BTC', tick: 'TOKEN', fiat: 'USD', effective_at: TIP - 50 }];
    throw new Error('Unexpected dispenser route query: ' + sql);
}

async function runRoute(size){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo) });
    const sourceRows = dispenserRows(size);
    const metrics = { active: 0, maxActive: 0, statements: 0 };
    db.resultCacheGeneration = async () => 1;
    db.oracleMirrorSource = (config, table) => ({ table });
    db.doQuery = async (config, sql) => {
        metrics.statements++;
        metrics.active++;
        metrics.maxActive = Math.max(metrics.maxActive, metrics.active);
        await new Promise((resolve) => setImmediate(resolve));
        try { return queryResult(sql, sourceRows); }
        finally { metrics.active--; }
    };
    const config = makeConfig({ coin: 'BTC', data: { method: 'getDispensers', query: { limit: size } } });
    const result = await db.getData(config);
    return { metrics, result, sourceRows };
}

function expectedResult(rows){
    return [rows.map((row) => ({ ...row, escrow_remaining: '100', current_status: 'open',
        price_stale: false, current_expiration: TIP + 500,
        payment_limits: { blocked_by: null, changing: false, buyers: [] }, closing: null })), rows.length];
}

describe('/dispensers bulk post-pass', function () {
    it('keeps output and statement count constant while overlapping at most three reads', async function () {
        const five = await runRoute(5);
        const fifty = await runRoute(50);

        expect(JSON.stringify(five.result)).to.equal(JSON.stringify(expectedResult(five.sourceRows)));
        expect(JSON.stringify(fifty.result)).to.equal(JSON.stringify(expectedResult(fifty.sourceRows)));
        expect(five.metrics.statements).to.equal(12);
        expect(fifty.metrics.statements).to.equal(five.metrics.statements);
        expect(five.metrics.maxActive).to.be.greaterThan(1).and.at.most(3);
        expect(fifty.metrics.maxActive).to.be.greaterThan(1).and.at.most(3);
    });
});
