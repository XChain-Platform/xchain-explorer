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
 * Confirmed-pending detector transitions and WebSocket routing.
 ********************************************************************/

'use strict';

const EventEmitter = require('events');
const sinon = require('sinon');
const { expect } = require('chai');
const ChangeDetector = require('../../../../src/ws/change_detector.js');
const Broadcaster = require('../../../../src/ws/broadcaster.js');
const ChannelManager = require('../../../../src/ws/channel_manager.js');
const Database = require('../../../../src/db/index.js');
const Utility = require('../../../../src/lib/utility.js');

const ROW = {
    tx_hash: 'aa11', block_index: 11, block_time: 1756200011,
    source: 'srcAddr', action: 'SEND', data: 'SEND|0|TOK|5|destAddr|memo'
};

function detectorWith(results) {
    const db = {
        getDecoderConfirmedPending: sinon.stub(),
        getStatus: sinon.stub().resolves([{
            indexer_state: { RBTC: 'behind' },
            indexer_wait_clears_at: { RBTC: '2026-12-17T12:00:00.000Z' }
        }])
    };
    results.forEach((result, i) => db.getDecoderConfirmedPending.onCall(i).resolves(result));
    const detector = new ChangeDetector({ db, pollInterval: 999999 });
    detector.trackCoin('RBTC');
    return { detector, db };
}

describe('ChangeDetector confirmed-pending initialization', function () {
    it('seeds the first poll without emitting', async function () {
        const { detector } = detectorWith([{ rows: [ROW], last_block: 10, decoder_tip: 11 }]);
        const pending = sinon.spy();
        const indexed = sinon.spy();
        detector.on('confirmed_pending', pending);
        detector.on('confirmed_indexed', indexed);

        await detector.checkConfirmedForCoin('RBTC');

        expect(pending.called).to.equal(false);
        expect(indexed.called).to.equal(false);
        expect(detector.confirmedState.RBTC.seenHashes.get('aa11')).to.equal(ROW);
    });

    it('emits a new hash once with indexer metadata', async function () {
        const { detector } = detectorWith([
            { rows: [], last_block: 10, decoder_tip: 11 },
            { rows: [ROW], last_block: 10, decoder_tip: 11 },
            { rows: [ROW], last_block: 10, decoder_tip: 11 }
        ]);
        const pending = sinon.spy();
        detector.on('confirmed_pending', pending);

        await detector.checkConfirmedForCoin('RBTC');
        await detector.checkConfirmedForCoin('RBTC');
        await detector.checkConfirmedForCoin('RBTC');

        expect(pending.callCount).to.equal(1);
        expect(pending.firstCall.args[0]).to.equal('RBTC');
        expect(pending.firstCall.args[1].indexer).to.deep.equal({
            last_block: 10,
            state: 'behind',
            wait_clears_at: '2026-12-17T12:00:00.000Z'
        });
    });
});

describe('ChangeDetector confirmed-pending indexing', function () {
    it('emits indexed once when the tip reaches the remembered block', async function () {
        const { detector } = detectorWith([
            { rows: [], last_block: 10, decoder_tip: 11 },
            { rows: [ROW], last_block: 10, decoder_tip: 11 },
            { rows: [], last_block: 11, decoder_tip: 11 },
            { rows: [], last_block: 12, decoder_tip: 12 }
        ]);
        const indexed = sinon.spy();
        detector.on('confirmed_indexed', indexed);

        for (let i = 0; i < 4; i++) await detector.checkConfirmedForCoin('RBTC');

        expect(indexed.callCount).to.equal(1);
        expect(indexed.firstCall.args).to.deep.equal(['RBTC', ROW]);
    });

    it('does not repeat indexed when a stale reader row overlaps the tip', async function () {
        const { detector } = detectorWith([
            { rows: [], last_block: 10, decoder_tip: 11 },
            { rows: [ROW], last_block: 10, decoder_tip: 11 },
            { rows: [ROW], last_block: 11, decoder_tip: 11 },
            { rows: [ROW], last_block: 11, decoder_tip: 11 }
        ]);
        const pending = sinon.spy();
        const indexed = sinon.spy();
        detector.on('confirmed_pending', pending);
        detector.on('confirmed_indexed', indexed);

        for (let i = 0; i < 4; i++) await detector.checkConfirmedForCoin('RBTC');

        expect(pending.callCount).to.equal(1);
        expect(indexed.callCount).to.equal(1);
    });
});

describe('ChangeDetector confirmed-pending resilience', function () {
    it('treats a null read as a no-op', async function () {
        const { detector } = detectorWith([
            { rows: [], last_block: 10, decoder_tip: 11 },
            { rows: [ROW], last_block: 10, decoder_tip: 11 },
            null,
            { rows: [ROW], last_block: 10, decoder_tip: 11 }
        ]);
        const pending = sinon.spy();
        const indexed = sinon.spy();
        detector.on('confirmed_pending', pending);
        detector.on('confirmed_indexed', indexed);

        for (let i = 0; i < 4; i++) await detector.checkConfirmedForCoin('RBTC');

        expect(pending.callCount).to.equal(1);
        expect(indexed.called).to.equal(false);
        expect(detector.confirmedState.RBTC.seenHashes.has('aa11')).to.equal(true);
    });

    it('drops a rolled-back hash silently while it remains above the tip', async function () {
        const { detector } = detectorWith([
            { rows: [], last_block: 10, decoder_tip: 11 },
            { rows: [ROW], last_block: 10, decoder_tip: 11 },
            { rows: [], last_block: 10, decoder_tip: 10 }
        ]);
        const pending = sinon.spy();
        const indexed = sinon.spy();
        detector.on('confirmed_pending', pending);
        detector.on('confirmed_indexed', indexed);

        for (let i = 0; i < 3; i++) await detector.checkConfirmedForCoin('RBTC');

        expect(pending.callCount).to.equal(1);
        expect(indexed.called).to.equal(false);
        expect(detector.confirmedState.RBTC.seenHashes.has('aa11')).to.equal(false);
    });

    it('keeps DB reads fixed as the pending set grows', async function () {
        async function readsFor(size) {
            const rows = Array.from({ length: size }, (_, i) => Object.assign({}, ROW, {
                tx_hash: i.toString(16).padStart(64, '0')
            }));
            const { detector, db } = detectorWith([
                { rows: [], last_block: 10, decoder_tip: 11 },
                { rows, last_block: 10, decoder_tip: 11 }
            ]);
            await detector.checkConfirmedForCoin('RBTC');
            const before = db.getDecoderConfirmedPending.callCount + db.getStatus.callCount;
            await detector.checkConfirmedForCoin('RBTC');
            return db.getDecoderConfirmedPending.callCount + db.getStatus.callCount - before;
        }

        expect(await readsFor(1)).to.equal(2);
        expect(await readsFor(200)).to.equal(2);
    });
});

function createClient(id) {
    return {
        id, coin: 'RBTC', chain: 'BTC', network: 'regtest',
        subscriptions: new Set(),
        ws: { readyState: 1, bufferedAmount: 0, send: sinon.stub() }
    };
}

function venue() {
    const db = Object.create(Database.prototype);
    db.util = new Utility();
    db.getExactAddressId = sinon.stub().resolves(null);
    const channelManager = new ChannelManager({ maxSubscriptions: 25 });
    const clients = new Map();
    const wsServer = {
        channelManager,
        explorer: { db },
        getClients: () => clients,
        addClient: (client) => clients.set(client.id, client)
    };
    const changeDetector = new EventEmitter();
    const broadcaster = new Broadcaster({ wsServer, changeDetector });
    return { wsServer, changeDetector, broadcaster };
}

function subscribeAddress(place, id, address) {
    const client = createClient(id);
    place.wsServer.addClient(client);
    place.wsServer.channelManager.subscribe(client, ['address'], { address });
    return client;
}

async function settle(place) {
    for (let i = 0; i < 5; i++)
        await (place.broadcaster._mempoolTails.get('RBTC') || Promise.resolve());
}

function frames(client) {
    return client.ws.send.getCalls().map((call) => JSON.parse(call.args[0]));
}

describe('Broadcaster confirmed transaction frames', function () {
    it('routes both frames to source and destination address channels', async function () {
        const place = venue();
        const source = subscribeAddress(place, 1, 'srcAddr');
        const destination = subscribeAddress(place, 2, 'destAddr');
        const confirmed = Object.assign({}, ROW, {
            indexer: { last_block: 10, state: 'behind', wait_clears_at: null }
        });

        place.changeDetector.emit('confirmed_pending', 'RBTC', confirmed);
        place.changeDetector.emit('confirmed_indexed', 'RBTC', ROW);
        await settle(place);

        expect(frames(source).map((frame) => frame.type)).to.deep.equal(['TX_CONFIRMED', 'TX_INDEXED']);
        expect(frames(destination).map((frame) => frame.type)).to.deep.equal(['TX_CONFIRMED', 'TX_INDEXED']);
        expect(frames(destination).map((frame) => frame.data.destinations)).to.deep.equal([
            ['destAddr'], ['destAddr']
        ]);
    });

    it('gives a types:[SEND] mempool subscriber both new frames', async function () {
        const place = venue();
        const client = createClient(3);
        place.wsServer.addClient(client);
        const result = place.wsServer.channelManager.subscribe(client, ['mempool'], { types: ['SEND'] });
        expect(result.success).to.equal(true);

        place.changeDetector.emit('confirmed_pending', 'RBTC', Object.assign({}, ROW, {
            indexer: { last_block: 10, state: 'behind', wait_clears_at: null }
        }));
        place.changeDetector.emit('confirmed_indexed', 'RBTC', ROW);
        await settle(place);

        expect(frames(client).map((frame) => frame.type)).to.deep.equal(['TX_CONFIRMED', 'TX_INDEXED']);
        expect(frames(client).map((frame) => frame.data.action)).to.deep.equal(['SEND', 'SEND']);
    });
});
