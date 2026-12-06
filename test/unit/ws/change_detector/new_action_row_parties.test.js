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
 **********************************************************************/

'use strict';

const { EventEmitter } = require('events');
const sinon = require('sinon');
const { expect } = require('chai');
const { mk } = require('../change_detector_methods.test/support/helpers.js');
const Broadcaster = require('../../../../src/ws/broadcaster.js');

function definePrefetchTests() {
    it('stamps sorted system parties and an empty array on every other row', async function () {
        const detector = mk();
        const actions = [
            { action: 'ORDER_MATCH', action_index: 11n },
            { action: 'ORDER_EXPIRE', action_index: 12n },
            { action: 'SEND', action_index: 13n }
        ];
        detector.db.getLifecycleParties = sinon.stub().resolves(new Map([
            ['11', new Set(['1z', '1a'])],
            ['12', new Set(['1b'])]
        ]));

        await detector.prefetchLifecycleReads({ coin: 'BTC' }, { actions });

        expect(actions.map((row) => row.parties)).to.deep.equal([
            ['1a', '1z'], ['1b'], []
        ]);
        expect(detector.db.getLifecycleParties.calledOnce).to.equal(true);
    });

    it('leaves the field unset when the lifecycle party read is unavailable', async function () {
        const detector = mk();
        const action = { action: 'ORDER_EXPIRE', action_index: 12n };
        delete detector.db.getLifecycleParties;

        await detector.prefetchLifecycleReads({ coin: 'BTC' }, { actions: [action] });

        expect(action).not.to.have.property('parties');
    });
}

function defineEmissionTests() {
    it('prefetches row parties before the live poll emits the action', async function () {
        const detector = mk();
        const action = { action: 'ORDER_MATCH', action_index: 1n, block_index: 1, source: null };
        detector.db.getMaxActionIndex.resolves(1n);
        detector.db.getActionsSince.resolves([action]);
        detector.db.getLifecycleParties = sinon.stub().resolves(new Map([
            ['1', new Set(['1taker', '1maker'])]
        ]));
        detector.state.BTC = { blockIndex: 0, actionIndex: 0n, initialized: true };
        const emitted = [];
        detector.on('action', (coin, row) => emitted.push([coin, row.parties]));

        await detector.checkCoin('BTC');

        expect(emitted).to.deep.equal([['BTC', ['1maker', '1taker']]]);
        expect(detector.db.getLifecycleParties.calledOnce).to.equal(true);
    });

    it('does not add internal parties to the wire NEW_ACTION data', function () {
        const changeDetector = new EventEmitter();
        const broadcaster = new Broadcaster({ wsServer: {}, changeDetector });
        sinon.stub(broadcaster, 'broadcastToChannelKey');

        changeDetector.emit('action', 'BTC', {
            action_index: 1n,
            action: 'ORDER_MATCH',
            tx_hash: 'abc',
            block_index: 2,
            source: null,
            status: 'valid',
            destinations: [],
            parties: ['1maker', '1taker']
        });

        const data = broadcaster.broadcastToChannelKey.firstCall.args[1].data;
        expect(Object.keys(data)).to.deep.equal([
            'action_index', 'action', 'tx_hash', 'block_index', 'source', 'status', 'destinations'
        ]);
        expect(data).not.to.have.property('parties');
    });
}

describe('NEW_ACTION rows carry prefetched lifecycle parties internally', function () {
    afterEach(() => sinon.restore());
    definePrefetchTests();
    defineEmissionTests();
});
