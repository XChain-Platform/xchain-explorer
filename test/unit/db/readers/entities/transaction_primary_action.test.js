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
 *********************************************************************/

'use strict';

const sinon      = require('sinon');
const { expect } = require('chai');
const Database   = require('../../../../../src/db/index.js');
const Utility    = require('../../../../../src/lib/utility.js');

function config(type, include) {
    return {
        coin: 'RBTC',
        data: {
            query: include ? { include } : {},
            search: type === 'tx_index' ? 4 : 'hash',
            type,
            sql: { where: { data: 'm.tx_index IS NOT NULL' } }
        }
    };
}

function makeDb() {
    const actions = [
        { action: 'EXECUTE', action_index: '9' },
        { action: 'SEND', action_index: '1' },
        { action: 'EXECUTE', action_index: '3' },
    ];
    const detail = { action: 'EXECUTE', action_index: '3', credits: null };
    const db = Object.create(Database.prototype);
    db.util = new Utility();
    db.doQuery = sinon.stub();
    db.doQuery.onFirstCall().resolves([{
        tx_index: 4,
        tx_hash: 'hash',
        block_index: 8,
        timestamp: 1700000000,
        source: 'source',
        _transaction_fee: '12',
        _transaction_data: 'payload'
    }]);
    db.doQuery.onSecondCall().resolves(actions);
    db.getTransactionData = sinon.stub().resolves({ fee: 99, data: 'repeat-read' });
    db.getActionSummaryData = sinon.stub().callsFake(async (_config, rows, options) => (
        options.includeActionData
            ? { actions: rows, actionData: new Map([[3, detail]]) }
            : rows
    ));
    return { actions, db, detail };
}

function expectedResponse(actions, primaryAction) {
    const response = {
        actions,
        tx_index: 4,
        tx_hash: 'hash',
        block_index: 8,
        timestamp: 1700000000,
        source: 'source',
        tx_data: 'payload',
        network_fee: 12
    };
    if(primaryAction) response.primary_action = primaryAction;
    return response;
}

function assertSingleTransactionRead(db) {
    const transactionReads = db.doQuery.getCalls().filter((call) =>
        /FROM\s+transactions\s+m/.test(String(call.args[1])));
    expect(db.doQuery.callCount).to.equal(2);
    expect(transactionReads).to.have.length(1);
    sinon.assert.notCalled(db.getTransactionData);
}

afterEach(function () { sinon.restore(); });

describe('Database#getTransaction primary action include', function () {
    it('embeds the lowest EXECUTE action from the summary bulk read', async function () {
        const { actions, db, detail } = makeDb();

        const [data] = await db.getTransaction(config('tx_hash', 'primary_action'));

        expect(data).to.deep.equal(expectedResponse(actions, detail));
        expect(JSON.stringify(data)).to.equal(JSON.stringify(expectedResponse(actions, detail)));
        assertSingleTransactionRead(db);
        sinon.assert.calledOnceWithExactly(db.getActionSummaryData, sinon.match.object,
            sinon.match.array, { includeActionData: true, bulkReads: true });
    });

    for(const type of ['tx_hash', 'tx_index']){
        it('reads a found transaction once by ' + type + ' and preserves its response', async function () {
            const { actions, db } = makeDb();

            const [data] = await db.getTransaction(config(type));

            expect(data).to.deep.equal(expectedResponse(actions));
            expect(JSON.stringify(data)).to.equal(JSON.stringify(expectedResponse(actions)));
            assertSingleTransactionRead(db);
            sinon.assert.calledOnceWithExactly(db.getActionSummaryData, sinon.match.object,
                sinon.match.array, { bulkReads: true });
        });
    }
});
