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

describe('UTXO tracker transaction block height', function () {
    afterEach(() => sinon.restore());

    const UNAVAILABLE = { available: false, block: null };

    // Answers every question with one block whose height is the given JSON text.
    function trackerSending(heightJson){
        const height = heightJson === undefined ? '' : ',"block_height":' + heightJson;
        const body = '{"jsonrpc":"2.0","id":1,"result":{"block_hash":"' + 'b'.repeat(64) + '"' + height +
            ',"sync":{"committed_height":4294967295,"committed_hash":"' + 'c'.repeat(64) + '"}}}';
        return sinon.stub(global, 'fetch').callsFake(async () => new Response(body));
    }

    const REFUSED = [
        ['a missing height', undefined], ['null', 'null'], ['an empty string', '""'],
        ['a decimal string', '"7"'], ['a hex string', '"0x10"'], ['true', 'true'], ['false', 'false'],
        ['an empty list', '[]'], ['a list holding a number', '[7]'], ['an object', '{"height":7}'],
        ['a negative number', '-1'], ['a fraction', '1.5'], ['a number past the exact range', '9007199254740992'],
        ['a number too large to hold', '1e400']
    ];
    for(const [index, [name, json]] of REFUSED.entries())
        it('refuses ' + name + ' and does not keep the answer', async function () {
            const fetchStub = trackerSending(json);
            const api = connector();
            const base = BASE + '/refused' + index;

            expect(await read(api, TXID, {}, base)).to.deep.equal(UNAVAILABLE);
            expect(await read(api, TXID, {}, base)).to.deep.equal(UNAVAILABLE);
            expect(fetchStub.callCount).to.equal(2);
        });

    it('passes the numbers the tracker sends, from 0 to its largest', async function () {
        for(const height of [0, 1, 6516380, 4294967295]){
            const fetchStub = trackerSending(String(height));
            const api = connector();
            const base = BASE + '/passed' + height;
            const expected = { available: true, block: {
                block_hash: 'b'.repeat(64), block_height: height,
                sync: { committed_height: 4294967295, committed_hash: 'c'.repeat(64) }
            } };

            expect(await read(api, TXID, {}, base)).to.deep.equal(expected);
            expect(await read(api, TXID, {}, base)).to.deep.equal(expected);
            expect(fetchStub.callCount).to.equal(1);
            fetchStub.restore();
        }
    });

    it('keeps one form of the same height', async function () {
        for(const [json, height] of [['-0', 0], ['7.0', 7], ['1e3', 1000]]){
            const fetchStub = trackerSending(json);
            const { block } = await read(connector(), TXID, {}, BASE + '/form' + json);

            expect(Object.is(block.block_height, height), json).to.equal(true);
            fetchStub.restore();
        }
    });
});
