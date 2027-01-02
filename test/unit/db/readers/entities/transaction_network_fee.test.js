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

const HASH = 'ABCDEF012345';

function config() {
    return {
        coin: 'TLTC',
        data: {
            search: HASH,
            type: 'tx_hash',
            sql: { where: { data: 'm.tx_index IS NOT NULL' } }
        }
    };
}

function makeDb(fee) {
    const db = Object.create(Database.prototype);
    db.util = new Utility();
    db.doQuery = sinon.stub();
    db.doQuery.onFirstCall().resolves([{
        tx_index: 9,
        tx_hash: HASH,
        block_index: 100,
        timestamp: 1787000100,
        source: 'sourceAddress',
        _transaction_fee: fee,
        _transaction_data: 'x'
    }]);
    db.doQuery.onSecondCall().resolves([]);
    db.getTransactionData = sinon.stub().resolves({ fee: 99, data: 'repeat-read' });
    db.getActionSummaryData = sinon.stub().callsFake(async (cfg, actions) => actions);
    return db;
}

afterEach(function () { sinon.restore(); });

describe('Database#getTransaction network fee', function () {
    it('returns the miner fee in satoshis without adding a query', async function () {
        const db = makeDb(1234);

        const [data] = await db.getTransaction(config());

        expect(data.network_fee).to.equal(1234);
        expect(data.tx_data).to.equal('x');
        sinon.assert.callCount(db.doQuery, 2);
        sinon.assert.notCalled(db.getTransactionData);
    });

    it('returns null when the indexed miner fee is null', async function () {
        const db = makeDb(null);

        const [data] = await db.getTransaction(config());

        expect(data.network_fee).to.equal(null);
        expect(data.tx_data).to.equal('x');
        sinon.assert.callCount(db.doQuery, 2);
        sinon.assert.notCalled(db.getTransactionData);
    });

    for(const saved of [0, '0', 0n]){
        it(`returns null when the saved miner fee is ${typeof saved} 0, which is never a measured fee`, async function () {
            const db = makeDb(saved);

            const [data] = await db.getTransaction(config());

            expect(data.network_fee).to.equal(null);
            sinon.assert.callCount(db.doQuery, 2);
            sinon.assert.notCalled(db.getTransactionData);
        });
    }

    it('returns null for a saved 0 in the summary the transaction page reads', async function () {
        const db = makeDb(0);
        const summary = config();
        summary.data.query = { view: 'summary' };

        const [data] = await db.getTransaction(summary);

        expect(data.compact).to.equal(true);
        expect(data.network_fee).to.equal(null);
        sinon.assert.callCount(db.doQuery, 2);
    });
});
