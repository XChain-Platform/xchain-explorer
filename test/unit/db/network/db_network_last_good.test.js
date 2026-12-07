'use strict';

// Regression proof: getNetwork must wait for each bounded reader to return its
// last-good value instead of replacing it with an earlier route-level fallback.
const proxyquire = require('proxyquire');
const sinon      = require('sinon');
const { expect } = require('chai');
const Utility    = require('../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../fixtures/mock-config.js');
const { makeConfig }           = require('../../../fixtures/mock-query-args.js');
const Database = proxyquire('../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

describe('a-network reader deadlines preserve last-good values', () => {
    afterEach(() => sinon.restore());

    it('serves reader values that arrive after the former route deadline', async () => {
        const configInfo = createConfigInfoStub();
        const db = new Database({ configInfo, util: new Utility(configInfo) });
        db.networkHttpDeadlineMs = 100;
        // These reader results arrive just after the former outer deadline. This
        // stands in for the readers' own timeout paths returning cached values.
        sinon.stub(db, 'getFeeEstimate').callsFake(() => new Promise((resolve) =>
            setTimeout(() => resolve({ low: 7, medium: 8, high: 9 }), 150)));
        sinon.stub(db, 'getCoinPriceUsd').callsFake(() => new Promise((resolve) =>
            setTimeout(() => resolve('50000.00000000'), 150)));
        sinon.stub(db, 'getDecoderMempoolCount').resolves(3);
        sinon.stub(db, 'getNodeMempoolCount').resolves(4);
        sinon.stub(db, 'getMaxBlockIndex').resolves(10);
        sinon.stub(db, 'getMaxBlockTime').resolves(1700000000);
        sinon.stub(db, 'getActionTotals').resolves({ sends: 1 });

        const [body] = await db.getNetwork(makeConfig({ coin: 'BTC', data: { method: 'getNetwork' } }));
        expect(body.fee).to.deep.equal({ low: 7, medium: 8, high: 9 });
        expect(body.coin.price.usd).to.equal('50000.00000000');
    });
});
