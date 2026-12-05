/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md.
 *
 **********************************************************************
 * The indexer time-boxes its wait for the block-processing
 * transaction mutex and answers `busy: true, retryable: true` rather
 * than queueing behind a whole block. This hop absorbs that answer:
 * the wallet reads /feequote on every fee-bearing compose with no
 * retry of its own, so a busy answer forwarded verbatim refuses the
 * compose exactly the way the 502 it replaced did.
 */

'use strict';

const sinon = require('sinon');
const { expect } = require('chai');
const XChainExplorer = require('../../../src/XChainExplorer.js');
const IndexerConnector = require('../../../src/connectors/indexer.js');
const logger = require('../../../src/observability').getLogger();

function fakeThis({ coin = { coin: 'btc', network: 'regtest' } } = {}) {
    return {
        configInfo: { getConfig: async () => ({}) },
        parseCoinCode: () => coin,
        util: { isNull: (v) => v === undefined || v === null || v === '' },
        feeQuoteWithBusyRetry: XChainExplorer.prototype.feeQuoteWithBusyRetry,
    };
}

function mockRes() {
    return {
        _status: 200, _json: null,
        status(c) { this._status = c; return this; },
        json(o) { this._json = o; return this; },
    };
}

async function call(ctx, query, params = { coin: 'RBTC' }) {
    const req = { params, query };
    const res = mockRes();
    await XChainExplorer.prototype.processFeeQuoteRequest.call(ctx, req, res);
    return res;
}

async function callExact(query) {
    const res = mockRes();
    const req = { params: { coin: 'RLTC' }, query, method: 'GET' };
    const ctx = Object.assign(fakeThis(), { processFeeQuoteRequest: XChainExplorer.prototype.processFeeQuoteRequest });
    await XChainExplorer.prototype.processFeeQuoteExactRequest.call(ctx, req, res);
    return res;
}

const BUSY = { supported: true, action: 'ISSUE', valid: false, busy: true, retryable: true, retryAfterMs: 2000, error: 'fee quote busy (the indexer is processing a block ...); retry shortly' };
const QUOTE = { supported: true, action: 'ISSUE', valid: true, requiredFeeSats: 2000 };

describe('processFeeQuoteRequest busy-retry', function () {
    let prevBudget;
    beforeEach(() => { prevBudget = process.env.EXPLORER_FEEQUOTE_BUSY_RETRY_MS; process.env.EXPLORER_FEEQUOTE_BUSY_RETRY_MS = '900'; });
    afterEach(() => {
        if (prevBudget === undefined) delete process.env.EXPLORER_FEEQUOTE_BUSY_RETRY_MS;
        else process.env.EXPLORER_FEEQUOTE_BUSY_RETRY_MS = prevBudget;
        sinon.restore();
    });

    it('retries past a busy answer and returns the quote the wallet was blocked on', async function () {
        sinon.stub(IndexerConnector, 'resolveIndexerUrl').returns('http://x:1');
        const stub = sinon.stub(IndexerConnector.prototype, 'feequote');
        stub.onCall(0).resolves(BUSY);
        stub.onCall(1).resolves(BUSY);
        stub.onCall(2).resolves(QUOTE);
        const res = await call(fakeThis(), { action: 'ISSUE', params: '0|NEWTICK', source: 'me' });
        expect(res._status).to.equal(200);
        expect(res._json).to.deep.equal(QUOTE);
        expect(stub.callCount).to.equal(3);
    });

    it('never re-asks a real verdict: one hop, answered verbatim', async function () {
        sinon.stub(IndexerConnector, 'resolveIndexerUrl').returns('http://x:1');
        // A quote the venue genuinely cannot price (stale oracle) is a verdict, not a stall.
        const invalid = { supported: true, valid: false, error: 'no current oracle price for BTC/USD' };
        const stub = sinon.stub(IndexerConnector.prototype, 'feequote').resolves(invalid);
        const res = await call(fakeThis(), { action: 'ISSUE', params: '0|NEWTICK', source: 'me' });
        expect(res._json).to.deep.equal(invalid);
        expect(stub.callCount).to.equal(1);
    });

    it('a valid quote is returned on the first hop', async function () {
        sinon.stub(IndexerConnector, 'resolveIndexerUrl').returns('http://x:1');
        const stub = sinon.stub(IndexerConnector.prototype, 'feequote').resolves(QUOTE);
        const res = await call(fakeThis(), { action: 'ISSUE', params: '0|NEWTICK', source: 'me' });
        expect(res._json).to.deep.equal(QUOTE);
        expect(stub.callCount).to.equal(1);
    });

});

describe('processFeeQuoteRequest busy-retry', function () {
    // Keep the budget tiny so the retry loop is a unit test, not a wait.
    let prevBudget;
    beforeEach(() => { prevBudget = process.env.EXPLORER_FEEQUOTE_BUSY_RETRY_MS; process.env.EXPLORER_FEEQUOTE_BUSY_RETRY_MS = '900'; });
    afterEach(() => {
        if (prevBudget === undefined) delete process.env.EXPLORER_FEEQUOTE_BUSY_RETRY_MS;
        else process.env.EXPLORER_FEEQUOTE_BUSY_RETRY_MS = prevBudget;
        sinon.restore();
    });

    it('gives up inside the budget and answers busy rather than holding the request open', async function () {
        sinon.stub(IndexerConnector, 'resolveIndexerUrl').returns('http://x:1');
        const stub = sinon.stub(IndexerConnector.prototype, 'feequote').resolves(BUSY);
        const started = Date.now();
        const res = await call(fakeThis(), { action: 'ISSUE', params: '0|NEWTICK', source: 'me' });
        const elapsed = Date.now() - started;
        expect(res._status).to.equal(200);
        expect(res._json.busy).to.equal(true);
        expect(res._json.retryable).to.equal(true);
        expect(elapsed).to.be.below(5000, 'bounded by EXPLORER_FEEQUOTE_BUSY_RETRY_MS');
        expect(stub.callCount).to.be.above(1, 'it did retry');
    });

    // A busy answer that is NOT flagged retryable is somebody else's contract; do not loop on it.
    it('does not retry a busy answer that is not marked retryable', async function () {
        sinon.stub(IndexerConnector, 'resolveIndexerUrl').returns('http://x:1');
        const stub = sinon.stub(IndexerConnector.prototype, 'feequote').resolves({ busy: true, valid: false });
        await call(fakeThis(), { action: 'ISSUE', params: '0|NEWTICK', source: 'me' });
        expect(stub.callCount).to.equal(1);
    });

    // The connector marks a transient failure; see feequote/feequote_upstream_failures.test.js
    // for which failures it marks and which it leaves as verdicts.
    it('a transport failure the connector marked transient is a retryable 502', async function () {
        sinon.stub(IndexerConnector, 'resolveIndexerUrl').returns('http://x:1');
        sinon.stub(IndexerConnector.prototype, 'feequote')
            .rejects(Object.assign(new Error('timeout of 5000ms exceeded'), { code: 'ECONNABORTED', retryable: true }));
        const res = await call(fakeThis(), { action: 'ISSUE', params: '0|NEWTICK', source: 'me' });
        expect(res._status).to.equal(502);
        expect(res._json.code).to.equal('UPSTREAM_ERROR');
        expect(res._json.retryable).to.equal(true);
    });

    it('input validation still runs before any hop', async function () {
        sinon.stub(IndexerConnector, 'resolveIndexerUrl').returns('http://x:1');
        const stub = sinon.stub(IndexerConnector.prototype, 'feequote').resolves(QUOTE);
        for (const action of ['send;drop', 'SEND|X', ' ', 'SEND' + ' '.repeat(253)]) {
            const res = await call(fakeThis(), { action });
            expect(res._status, action).to.equal(400);
            expect(res._json.code, action).to.equal('INVALID_ACTION');
        }
        expect(stub.callCount).to.equal(0, 'invalid names never reach the indexer');
        for (const action of ['send', ' SEND ', 'transfer', 'batch']) {
            const res = await call(fakeThis(), { action });
            expect(res._status, action).to.equal(200);
        }
        expect(stub.args.map((args) => args[0].action)).to.deep.equal(
            ['send', ' SEND ', 'transfer', 'batch'], 'the literal action wire is preserved');
    });
});

describe('processFeeQuoteRequest POST body path', function () {
    afterEach(() => sinon.restore());

    async function post(body) {
        const res = mockRes();
        await XChainExplorer.prototype.processFeeQuoteRequest.call(fakeThis(), { params: { coin: 'RBTC' }, query: {}, method: 'POST', body }, res);
        return res;
    }

    it('reads the JSON body and accepts params above the query cap', async function () {
        sinon.stub(IndexerConnector, 'resolveIndexerUrl').returns('http://x');
        const stub = sinon.stub(IndexerConnector.prototype, 'feequote').resolves(QUOTE);
        const big = 'a'.repeat(20000);
        const res = await post({ action: 'ISSUE', params: big });
        expect(res._status).to.equal(200);
        expect(stub.firstCall.args[0].params).to.equal(big);
    });

    it('rejects params over MAX_PREFLIGHT_PARAMS_LENGTH', async function () {
        sinon.stub(IndexerConnector, 'resolveIndexerUrl').returns('http://x');
        const res = await post({ action: 'ISSUE', params: 'a'.repeat(XChainExplorer.MAX_PREFLIGHT_PARAMS_LENGTH + 1) });
        expect(res._status).to.equal(400);
    });

    it('rejects non-string fields and missing action', async function () {
        sinon.stub(IndexerConnector, 'resolveIndexerUrl').returns('http://x');
        expect((await post({ action: 'ISSUE', params: { a: 1 } }))._status).to.equal(400);
        expect((await post(undefined))._status).to.equal(400);
    });
});

describe('processFeeQuoteExactRequest', function () {
    const KEY = 'exact-route-secret';
    let savedKey;

    beforeEach(function () {
        savedKey = process.env.EXPLORER_INDEXER_API_KEY;
        process.env.EXPLORER_INDEXER_API_KEY = KEY;
    });

    afterEach(function () {
        if(savedKey === undefined) delete process.env.EXPLORER_INDEXER_API_KEY;
        else process.env.EXPLORER_INDEXER_API_KEY = savedKey;
        sinon.restore();
    });

    it('proxies an EXECUTE exact quote and returns the indexer body unchanged', async function () {
        sinon.stub(IndexerConnector, 'resolveIndexerUrl').returns('http://x:1');
        const quote = { supported: true, action: 'EXECUTE', valid: true, requiredFeeSats: 9001 };
        const call = sinon.stub(IndexerConnector.prototype, 'feequoteexact').resolves(quote);
        const query = { action: 'EXECUTE', params: '0|contract|method', source: 'payer', feeOutputSats: '9001' };
        const res = await callExact(query);
        expect(res._status).to.equal(200);
        expect(res._json).to.equal(quote);
        expect(call.firstCall.args[0]).to.deep.equal(query);
    });

    it('refuses every action other than EXECUTE before the indexer call', async function () {
        sinon.stub(IndexerConnector, 'resolveIndexerUrl').returns('http://x:1');
        const call = sinon.stub(IndexerConnector.prototype, 'feequoteexact');
        const res = await callExact({ action: 'SEND', params: '0|XCHAIN|1|dest' });
        expect(res._status).to.equal(400);
        expect(res._json).to.deep.equal({ error: 'feequoteexact only accepts EXECUTE', code: 'INVALID_ACTION' });
        expect(call.callCount).to.equal(0);
    });

    it('returns 503 naming the missing key setting without making an upstream call', async function () {
        delete process.env.EXPLORER_INDEXER_API_KEY;
        sinon.stub(IndexerConnector, 'resolveIndexerUrl').returns('http://x:1');
        const call = sinon.stub(IndexerConnector.prototype, 'feequoteexact');
        const res = await callExact({ action: 'EXECUTE', params: '0|contract|method' });
        expect(res._status).to.equal(503);
        expect(res._json.code).to.equal('INDEXER_API_KEY_NOT_CONFIGURED');
        expect(res._json.error).to.include('EXPLORER_INDEXER_API_KEY');
        expect(call.callCount).to.equal(0);
    });

    it('never includes the key in an error response or log line', async function () {
        sinon.stub(IndexerConnector, 'resolveIndexerUrl').returns('http://x:1');
        sinon.stub(IndexerConnector.prototype, 'feequoteexact').rejects(new Error('upstream included ' + KEY));
        const logged = sinon.stub(logger, 'error');
        const res = await callExact({ action: 'EXECUTE', params: '0|contract|method' });
        expect(res._status).to.equal(502);
        expect(JSON.stringify(res._json)).to.not.include(KEY);
        expect(JSON.stringify(logged.args)).to.not.include(KEY);
    });
});
