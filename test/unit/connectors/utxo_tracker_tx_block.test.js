/*********************************************************************
 * Copyright © 2025–2026 Dankest, LLC
 * SPDX-License-Identifier: AGPL-3.0-or-later
 ********************************************************************/

'use strict';

const proxyquire = require('proxyquire');
const sinon = require('sinon');
const { expect } = require('chai');

const BASE = 'http://tracker-tx.test';
const TXID = 'a'.repeat(64);
const logger = { getLogger: () => ({ warn() {}, info() {}, error() {} }) };

function connector(){
    return proxyquire('../../../src/connectors/utxo_tracker.js', { '../observability': logger });
}

function read(api, txid = TXID, env = {}, base = BASE){
    return api.readTrackerTxBlock({ base, txid, client: '198.51.100.7', coin: 'RBTC', env });
}

describe('UTXO tracker transaction block connector', function () {
    afterEach(() => sinon.restore());

    it('applies the connector time limit to the one tracker question', async function () {
        const signal = {};
        const timeout = sinon.stub(AbortSignal, 'timeout').returns(signal);
        const fetchStub = sinon.stub(global, 'fetch').resolves(new Response(
            '{"jsonrpc":"2.0","id":1,"result":null}'
        ));

        expect(await read(connector())).to.deep.equal({ available: true, block: null });
        sinon.assert.calledOnceWithExactly(timeout, 2500);
        expect(fetchStub.firstCall.args[1].signal).to.equal(signal);
    });

    it('keeps a block answer in the short bounded cache', async function () {
        const clock = sinon.useFakeTimers({ now: 1000, toFake: ['Date'] });
        const block = { block_hash: 'b'.repeat(64), block_height: 7, sync: { committed_height: 9 } };
        const fetchStub = sinon.stub(global, 'fetch').callsFake(async () => new Response(JSON.stringify({
            jsonrpc: '2.0', id: 1, result: block
        })));
        const api = connector();

        const base = BASE + '/cache';
        expect((await read(api, TXID, {}, base)).block).to.deep.equal(block);
        expect((await read(api, TXID, {}, base)).block).to.deep.equal(block);
        expect(fetchStub.callCount).to.equal(1);
        clock.tick(5001);
        expect((await read(api, TXID, {}, base)).block).to.deep.equal(block);
        expect(fetchStub.callCount).to.equal(2);
    });

    it('sheds random hashes through the existing fair-share budget', async function () {
        const fetchStub = sinon.stub(global, 'fetch').callsFake(async () => new Response(
            '{"jsonrpc":"2.0","id":1,"result":null}'
        ));
        const api = connector();
        const env = { EXPLORER_TRACKER_EGRESS_RPM: '4' };

        const answers = [];
        for(let i = 0; i < 10; i++)
            answers.push(await read(api, String(i).padStart(64, '0'), env, BASE + '/shed'));

        expect(fetchStub.callCount).to.equal(4);
        expect(answers.filter(answer => !answer.available)).to.have.length(6);
    });
});
