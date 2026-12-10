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
 ********************************************************************/

'use strict';

const { expect } = require('chai');
const Utility = require('../../../../src/lib/utility.js');
const { methods, parseHistoryInclude } = require('../../../../src/explorer/address_history.js');
const { createConfigInfoStub } = require('../../../fixtures/mock-config.js');

const util = new Utility(createConfigInfoStub());

function summaryFor(row){
    return {
        details: { action: row.action, action_index: Number(row.action_index) },
        status: row.action === 'SEND' ? 'valid' : 'invalid'
    };
}

function fixture(size){
    let statements = 0;
    const page = Array.from({ length: size }, (_, offset) => ({
        action_index: size - offset,
        addresses: ['address-1']
    }));
    const rows = page.map((row) => ({
        action_index: row.action_index,
        action: row.action_index % 2 ? 'SEND' : 'DIVIDEND',
        block_index: 100 + row.action_index,
        timestamp: 1700000000 + row.action_index,
        tx_hash: 'hash-' + row.action_index,
        tx_index: row.action_index,
        parent_batch_action_index: null
    }));
    const db = {
        async getAddressHistoryPage(){ statements++; return structuredClone(page); },
        async getAddressHistoryRows(){ statements++; return structuredClone(rows); },
        async getAddressHistoryEffects(){ statements++; return []; },
        async getActionSummaryData(config, actions, options){
            statements++;
            expect(options).to.deep.equal({ bulkReads: true });
            for(const row of actions) Object.assign(row, summaryFor(row));
            return actions;
        }
    };
    return { reader: { db, util }, statements: () => statements };
}

async function read(size, include){
    const run = fixture(size);
    const body = await methods.readAddressHistory.call(run.reader,
        { coin: 'BTC', data: {} }, ['address-1'],
        { limit: size, before: null, since: null, until: null, include });
    return { body, statements: run.statements() };
}

describe('batch address history optional summaries', function () {
    it('keeps four statements at page sizes 5 and 50', async function () {
        for(const size of [5, 50]){
            const result = await read(size, ['details', 'status']);
            expect(result.statements, 'statements at page size ' + size).to.equal(4);
            expect(result.body.actions).to.have.length(size);
        }
    });

    it('copies every details and status value from the per-address summary reader', async function () {
        const { body } = await read(5, ['details', 'status']);
        for(const row of body.actions){
            const expected = summaryFor(row);
            expect(row.details).to.deep.equal(expected.details);
            expect(row.status).to.equal(expected.status);
        }
    });

    it('keeps the legacy response bytes unchanged when include is absent', async function () {
        const omitted = await read(5, []);
        const defaulted = await read(5);
        expect(omitted.statements).to.equal(3);
        expect(defaulted.statements).to.equal(3);
        expect(JSON.stringify(defaulted.body)).to.equal(JSON.stringify(omitted.body));
        expect(defaulted.body.actions.some((row) => 'details' in row || 'status' in row)).to.equal(false);
    });

    it('accepts only the two documented include names', function () {
        expect(parseHistoryInclude({ include: ['details', 'status', 'details'] }))
            .to.deep.equal({ include: ['details', 'status'] });
        expect(parseHistoryInclude({ include: ['details', 'fees'] }).refusal.code)
            .to.equal('INVALID_INCLUDE');
    });
});
