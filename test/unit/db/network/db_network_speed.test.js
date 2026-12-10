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
 * Route-level speed guard for /{COIN}/api/network.
 *********************************************************************/

'use strict';

const proxyquire = require('proxyquire');
const sinon      = require('sinon');
const { expect } = require('chai');
const Utility    = require('../../../../src/lib/utility.js');
const coins      = require('../../../../src/coins');
const { createConfigInfoStub } = require('../../../fixtures/mock-config.js');
const { makeConfig }           = require('../../../fixtures/mock-query-args.js');

const Database = proxyquire('../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

function makeDb(){
    const configInfo = createConfigInfoStub();
    return new Database({ configInfo, util: new Utility(configInfo) });
}

function cfg(){
    return makeConfig({ coin: 'BTC', data: { method: 'getNetwork' } });
}

async function countRouteStatements(rowCount){
    const db = makeDb();
    db.pools = { BTC: { config: { database: 'xchain_btc' }, pool: {} } };
    const query = async (config, sql) => {
        if(/information_schema/i.test(sql)) return [{ TABLE_NAME: 'sends' }];
        if(/AS t, COUNT\(\*\) AS c/.test(sql)) return [{ t: 'sends', c: rowCount }];
        if(/full_node_verifications/.test(sql)) return [{ action: 'full_node_verifications', count: rowCount }];
        if(/MAX\(block_index\)/.test(sql)) return [{ max_index: rowCount }];
        return [{ block_time: 1700000000 + rowCount }];
    };
    let statements = 0;
    db.doQuery = async (...args) => { statements++; return query(...args); };
    sinon.stub(db, 'getDecoderMempoolCount').resolves(rowCount);
    sinon.stub(db, 'getNodeMempoolCount').resolves(rowCount * 2);
    sinon.stub(db, 'getFeeEstimate').resolves({ low: 1, medium: 2, high: 3 });
    sinon.stub(db, 'getCoinPriceUsd').resolves(String(rowCount));
    const [body] = await db.getNetwork(cfg());
    return { body, statements };
}

async function readWithSixGatedStarts(){
    const db = makeDb();
    const started = [], releases = [];
    const gate = (name, value) => new Promise((resolve) => {
        started.push(name);
        releases.push(() => resolve(value));
        if(started.length === 6) releases.forEach((release) => release());
    });
    sinon.stub(db, 'getMaxBlockIndex').callsFake(() => gate('block', 5));
    sinon.stub(db, 'getMaxBlockTime').callsFake(() => gate('time', 6));
    sinon.stub(db, 'getDecoderMempoolCount').callsFake(() => gate('decoder', 7));
    sinon.stub(db, 'getNodeMempoolCount').callsFake(() => gate('node', 8));
    sinon.stub(db, 'getFeeEstimate').callsFake(() => gate('fee', { low: 1, medium: 2, high: 3 }));
    sinon.stub(db, 'getCoinPriceUsd').callsFake(() => gate('price', '9.00'));
    sinon.stub(db, 'getActionTotals').resolves({ sends: 5 });
    const [body] = await db.getNetwork(cfg());
    return { body, started };
}

function expectedConcurrentBody(){
    return {
        totals: { sends: 5 },
        network: { block: 5, time: 6, unconfirmed: 7, unconfirmed_node: 8 },
        fee: { low: 1, medium: 2, high: 3 },
        coin: {
            name: 'Bitcoin',
            symbol: 'BTC',
            price: { btc: '1.00000000', usd: '9.00' }
        },
        xchain: {
            name: 'XChain',
            symbol: 'XCHAIN',
            price: { btc: '0.00000000', usd: '0.00' }
        },
        finality: coins.resolveConfirmations({}, 'mainnet')
    };
}

describe('/{COIN}/api/network speed', function () {
    afterEach(() => sinon.restore());

    it('keeps statements flat and starts independent reads together', async function () {
        const small = await countRouteStatements(5);
        sinon.restore();
        const large = await countRouteStatements(50);
        expect(small.statements).to.equal(large.statements);
        expect(small.statements).to.equal(5);
        expect(small.body.totals.sends).to.equal(5);
        expect(large.body.totals.sends).to.equal(50);
        sinon.restore();
        const concurrent = await readWithSixGatedStarts();
        expect(concurrent.started).to.have.length(6);
        expect(JSON.stringify(concurrent.body), 'response field order or value changed')
            .to.equal(JSON.stringify(expectedConcurrentBody()));
    });
});
