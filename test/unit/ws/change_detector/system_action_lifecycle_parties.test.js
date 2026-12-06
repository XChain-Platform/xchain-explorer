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
 **********************************************************************
 *
 * Lifecycle frames of actions the indexer mints itself (matches and expiry
 * passes) name their parties in `destinations`, read once per poll or replay,
 * and reach those parties' address channels live and on catch-up replay. The
 * NEW_ACTION also reaches each party as an address-stamped copy.
 * Unit tests for src/ws/change_detector/lifecycle.js, extractAddresses in
 * src/ws/broadcaster/channels.js and the replay batch in catch_up.js.
 */

'use strict';

const { EventEmitter } = require('events');
const sinon = require('sinon');
const { expect } = require('chai');
const { mk } = require('../change_detector_methods.test/support/helpers.js');
const partyReaders    = require('../../../../src/db/readers/action_detail_io/lifecycle_parties.js');
const ChangeDetector  = require('../../../../src/ws/change_detector.js');
const WebSocketServer = require('../../../../src/ws/websocket_server.js');
const Broadcaster     = require('../../../../src/ws/broadcaster.js');

const systemRow = (i, action) => ({ action, action_index: i, block_index: 10, source: null, destinations: [] });

// A detector polling `actions` over the real party reader, whose one statement
// answers party `p<index>` for every index it binds, or rejects with `fail`.
function pollWith(actions, fail) {
    const det = mk();
    det.db.util = { isNull: (v) => v === null || v === undefined };
    det.db.getLifecycleParties = partyReaders.getLifecycleParties;
    det.db.getBetActionFeedIndex = sinon.stub().resolves(null);
    const answer = async (config, sql, args) => args.map((i) => ({ action_index: i, address: 'p' + i }));
    det.db.doQuery = sinon.stub().callsFake(answer);
    if (fail) {
        det.db.doQuery.onFirstCall().rejects(fail);
        det.db.doQuery.onSecondCall().callsFake(answer);
    }
    det.state.BTC = { blockIndex: 0, actionIndex: 0n, initialized: true };
    det.db.getMaxActionIndex.resolves(BigInt(actions.length));
    det.db.getActionsSince.resolves(actions);
    const frames = [];
    det.on('lifecycle_event', (c, e) => frames.push(e));
    return { det, frames };
}

describe('lifecycle frames of source-less system actions name their parties', function () {
    afterEach(() => sinon.restore());

    it('puts the parties in destinations and leaves source null', async function () {
        const { det, frames } = pollWith([systemRow(1n, 'ORDER_MATCH'), systemRow(2n, 'DISPENSER_EXPIRE'),
            systemRow(3n, 'CROSS_SETTLE')]);
        await det.checkCoin('BTC');
        expect(frames.map((f) => [f.type, f.data.source, f.data.destinations])).to.deep.equal([
            ['ORDER_MATCH', null, ['p1']], ['DISPENSER_EXPIRED', null, ['p2']], ['CROSS_SETTLE', null, ['p3']]
        ]);
    });

    it('reads parties in one statement per poll whatever the batch size', async function () {
        const types = ['ORDER_MATCH', 'ORDER_EXPIRE', 'SWAP_MATCH', 'SWAP_EXPIRE', 'COINPAY_EXPIRE', 'BET_EXPIRE'];
        for (const size of [2, 24]) {
            const rows = Array.from({ length: size }, (_, i) => systemRow(BigInt(i + 1), types[i % types.length]));
            const { det, frames } = pollWith(rows);
            await det.checkCoin('BTC');
            expect(det.db.doQuery.callCount, 'statements at ' + size).to.equal(1);
            expect(frames).to.have.lengthOf(size);
        }
    });

    it('issues no read for a batch with no system action', async function () {
        const rows = [{ action: 'DISPENSE', action_index: 1n, source: '1buyer', destinations: [] },
            { action: 'SEND', action_index: 2n, source: '1a', destinations: ['1b'] }];
        const { det, frames } = pollWith(rows);
        await det.checkCoin('BTC');
        expect(det.db.doQuery.called).to.equal(false);
        expect(frames.map((f) => f.data.destinations)).to.deep.equal([undefined]);
    });

    it('still emits the frame without destinations when the party read fails', async function () {
        const { det, frames } = pollWith([systemRow(1n, 'ORDER_MATCH'), systemRow(2n, 'SWAP_EXPIRE')], new Error('down'));
        let failure;
        try { await det.checkCoin('BTC'); } catch (err) { failure = err; }
        expect(failure).to.have.property('message', 'down');
        expect(frames).to.deep.equal([]);
        expect(det.state.BTC.actionIndex).to.equal(0n);

        await det.checkCoin('BTC');
        expect(frames.map((f) => [f.type, f.data.destinations])).to.deep.equal([
            ['ORDER_MATCH', ['p1']], ['SWAP_EXPIRED', ['p2']]
        ]);
        expect(det.db.doQuery.callCount).to.equal(2);
        expect(det.state.BTC.actionIndex).to.equal(2n);
    });
});

describe('extractAddresses reads the destinations of a lifecycle payload', function () {
    it('adds every named party beside the singular fields and skips empty entries', function () {
        const b = new Broadcaster({ wsServer: { clients: new Map() }, changeDetector: new EventEmitter() });
        const got = b.extractAddresses({ source: null, payer_address: '1payer', destinations: ['1a', '', null, '1payer'] });
        expect([...got]).to.deep.equal(['1payer', '1a']);
        expect([...b.extractAddresses({ source: '1s' })]).to.deep.equal(['1s']);
    });
});

const ROWS = [systemRow(5, 'ORDER_MATCH'), systemRow(6, 'ORDER_EXPIRE'), systemRow(7, 'CROSS_SETTLE')];
const PARTIES = new Map([['5', new Set(['1maker', '1taker'])], ['6', new Set(['1maker'])],
    ['7', new Set(['1maker'])]]);

function setup() {
    const db = {
        getMaxActionIndex:       sinon.stub().resolves(7),
        getActionsSince:         sinon.stub().resolves(ROWS),
        getOrderMatchSettlement: sinon.stub().resolves(null),
        getLifecycleParties:     sinon.stub().resolves(PARTIES)
    };
    const detector = new ChangeDetector({ db });
    const s = new WebSocketServer({ explorer: { db }, broadcaster: null });
    s.broadcaster = new Broadcaster({ wsServer: s, changeDetector: detector });
    return { db, detector, s };
}

function addClient(s, id) {
    const client = {
        id, coin: 'BTC', chain: 'BTC', network: 'mainnet',
        ws: { readyState: 1, bufferedAmount: 0, send: sinon.spy() },
        subscriptions: new Set(), snapshotInProgress: false, catchUpInProgress: false
    };
    s.clients.set(id, client);
    return client;
}

const outbound = (client) => client.ws.send.getCalls().map((c) => JSON.parse(c.args[0]));

const sent = (client) => outbound(client)
    .filter((m) => !['SUBSCRIBED', 'CATCH_UP_COMPLETE'].includes(m.type))
    .map((m) => [m.type, m.data.action_index, m.data.destinations, m.data.address]);

async function settle() { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); }

function registerReplayPartyReadFailureTest() {
    it('returns a retryable error when replay party routing cannot be read', async function () {
        const { db, s } = setup();
        db.getLifecycleParties.rejects(new Error('down'));
        const client = addClient(s, 1);
        s.handleSubscribe(client, { action: 'subscribe', channels: ['address'],
            params: { address: '1maker', since_action_index: '0' }, id: 'r' });
        await settle();

        const messages = client.ws.send.getCalls().map((c) => JSON.parse(c.args[0]));
        expect(messages.find((m) => m.type === 'error').data.code).to.equal('CATCH_UP_NOT_READY');
        expect(messages.some((m) => m.type === 'CATCH_UP_COMPLETE')).to.equal(false);
        expect(messages.some((m) => m.type === 'ORDER_MATCH')).to.equal(false);
    });
}

function registerLiveAndReplayDeliveryTest() {
    it('delivers live and on replay to a named party only, with an address-stamped NEW_ACTION copy', async function () {
        const { db, detector, s } = setup();
        const party = addClient(s, 1);
        const bystander = addClient(s, 2);
        const replayed = addClient(s, 3);
        const filtered = addClient(s, 4);
        s.handleSubscribe(party, { action: 'subscribe', channels: ['address'], params: { address: '1maker' }, id: 'a' });
        s.handleSubscribe(bystander, { action: 'subscribe', channels: ['address'], params: { address: '1other' }, id: 'b' });
        s.handleSubscribe(filtered, { action: 'subscribe', channels: ['address'],
            params: { address: '1maker', types: ['CROSS_SETTLE'] }, id: 'f' });
        const batch = { actions: ROWS, parties: undefined };
        await detector.prefetchLifecycleReads({ coin: 'BTC' }, batch);
        for (const row of ROWS) {
            detector.emit('action', 'BTC', row);
            await detector.emitLifecycleEvents('BTC', { coin: 'BTC' }, row, batch);
        }
        expect(db.getLifecycleParties.callCount).to.equal(1);

        s.handleSubscribe(replayed, { action: 'subscribe', channels: ['address'],
            params: { address: '1maker', since_action_index: '0' }, id: 'r' });
        await settle();

        const expected = [['NEW_ACTION', 5, [], '1maker'], ['ORDER_MATCH', 5, ['1maker', '1taker'], undefined],
            ['NEW_ACTION', 6, [], '1maker'], ['ORDER_EXPIRED', 6, ['1maker'], undefined],
            ['NEW_ACTION', 7, [], '1maker'], ['CROSS_SETTLE', 7, ['1maker'], undefined]];
        expect(sent(party)).to.deep.equal(expected);
        expect(sent(replayed)).to.deep.equal(expected);
        expect(sent(bystander)).to.deep.equal([]);
        expect(sent(filtered)).to.deep.equal([
            ['NEW_ACTION', 7, [], '1maker'], ['CROSS_SETTLE', 7, ['1maker'], undefined]
        ]);
        expect(db.getLifecycleParties.callCount).to.equal(2);
    });
}

function registerSharedSocketDeliveryTest() {
    it('sends a shared socket one separately stamped copy per party address', function () {
        const { detector, s } = setup();
        const shared = addClient(s, 1);
        const actions = addClient(s, 2);
        s.handleSubscribe(shared, { action: 'subscribe', channels: ['address'], params: { address: '1maker' }, id: 'm' });
        s.handleSubscribe(shared, { action: 'subscribe', channels: ['address'], params: { address: '1taker' }, id: 't' });
        s.handleSubscribe(actions, { action: 'subscribe', channels: ['actions'], params: {}, id: 'a' });

        detector.emit('action', 'BTC', { ...ROWS[0], parties: ['1maker', '1taker'] });

        expect(sent(shared)).to.deep.equal([
            ['NEW_ACTION', 5, [], '1maker'], ['NEW_ACTION', 5, [], '1taker']
        ]);
        expect(sent(actions)).to.deep.equal([['NEW_ACTION', 5, [], undefined]]);
        const sharedFrames = outbound(shared).filter((frame) => frame.type === 'NEW_ACTION');
        const actionsFrame = outbound(actions).find((frame) => frame.type === 'NEW_ACTION');
        expect(sharedFrames.every((frame) => Object.hasOwn(frame.data, 'address'))).to.equal(true);
        expect(actionsFrame.data).not.to.have.own.property('address');
    });
}

function registerReplayRouteDeduplicationTest() {
    it('replays shared original data once across its delivery routes', async function () {
        const { db, s } = setup();
        db.getMaxActionIndex.resolves(5);
        db.getActionsSince.resolves([{ ...ROWS[0], source: '1source', destinations: ['1destination'] }]);
        db.getLifecycleParties.resolves(new Map());
        const client = addClient(s, 1);

        await s.handleCatchUp(client, '0', {}, 'r');

        const frames = outbound(client).filter((frame) => frame.type === 'NEW_ACTION');
        expect(frames).to.have.lengthOf(1);
        expect(frames[0].data).not.to.have.own.property('address');
    });
}

function registerReplayBatchReadTest() {
    it('reads parties once per catch-up replay whatever the replay size', async function () {
        for (const size of [2, 30]) {
            const rows = Array.from({ length: size }, (_, i) => systemRow(i + 1, i % 2 ? 'SWAP_EXPIRE' : 'ORDER_EXPIRE'));
            const { db, s } = setup();
            db.getMaxActionIndex.resolves(size);
            db.getActionsSince.resolves(rows);
            const client = addClient(s, 1);
            s.handleSubscribe(client, { action: 'subscribe', channels: ['actions'], params: { since_action_index: '0' }, id: 'r' });
            await settle();
            expect(db.getLifecycleParties.callCount, 'reads at ' + size).to.equal(1);
            expect(sent(client).filter((f) => f[0] !== 'NEW_ACTION')).to.have.lengthOf(size);
        }
    });
}

describe('system action lifecycle frames reach their parties address channels', function () {
    afterEach(() => sinon.restore());

    registerLiveAndReplayDeliveryTest();
    registerSharedSocketDeliveryTest();
    registerReplayRouteDeduplicationTest();
    registerReplayBatchReadTest();
    registerReplayPartyReadFailureTest();
});
