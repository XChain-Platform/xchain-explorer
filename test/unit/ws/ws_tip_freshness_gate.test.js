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
 * The frozen-replica freshness gate the HTTP path has long enforced (503
 * COIN_DATA_STALE) was absent from every WebSocket serving boundary, so a
 * replica whose tip had aged past EXPLORER_TIP_MAX_AGE_S kept answering
 * WELCOME / CATCH_UP / SNAPSHOT out of frozen tables, stamped with a
 * current `timestamp` and carrying no marker.
 *
 * The contract these tests pin:
 *   - WELCOME is the handshake, so it is ANNOTATED (a top-level `stale: true`,
 *     repeated as `data.stale`), never withheld, and the marker is absent (not
 *     false) when the tip is fresh.
 *   - CATCH_UP and SNAPSHOT are chain DATA, so they FAIL CLOSED through the
 *     existing `error` frame with code COIN_DATA_STALE.
 ********************************************************************/

'use strict';

const sinon = require('sinon');
const { expect } = require('chai');
const WebSocketServer = require('../../../src/ws/websocket_server.js');
const ChangeDetector  = require('../../../src/ws/change_detector.js');
const Broadcaster     = require('../../../src/ws/broadcaster.js');
const ReadGate        = require('../../../src/ws/websocket_server/read_gate.js');
const { makeDb }      = require('../db/core/db_data_methods.test/support/helpers.js');

// Collect every frame the server writes to this client.
function makeClient(coin) {
    const frames = [];
    return {
        client: {
            id: 1, coin: coin || 'BTC', chain: 'BTC', network: 'mainnet',
            ws: { readyState: 1, send: (raw) => frames.push(JSON.parse(raw)) },
            subscriptions: new Set(),
            snapshotInProgress: false,
            catchUpInProgress: false
        },
        frames
    };
}

// db double carrying the reads each serving boundary makes, plus the gate.
function makeServer(stale, dbExtra) {
    const db = {
        isCoinTipStale: async () => stale,
        getMaxBlockIndex:    async () => 100,
        getMaxActionIndex:   async () => 200n,
        getActionsSince:     async () => [],
        getAddressBalances:  async () => [{ tick: 'XCHAIN', quantity: '5' }],
        getAddressBalanceCeiling: async () => '1',
        getAddressBalancesPage: async () => ({
            balances: [{ tick: 'XCHAIN', quantity: '5' }], nextCursor: '1', done: true
        }),
        getTokenInfo:        async () => ({ tick: 'XCHAIN' }),
        getMarketInfo:       async () => ({}),
        getDispenserInfo:    async () => ({}),
        ...(dbExtra || {})
    };
    return new WebSocketServer({ explorer: { db, version: '1.0.0' }, broadcaster: null });
}

const typesOf = (frames, t) => frames.filter((f) => f.type === t);

// Replay one row through the real fields projection and return its NEW_ACTION frames.
async function replayWithFields(stale) {
    const s = makeServer(stale, {
        getActionsSince: async () => [{ action_index: 7n, action: 'SEND', block_index: 5 }]
    });
    s.broadcaster = { passesFilter: () => true, applyFieldsProjection: Broadcaster.prototype.applyFieldsProjection };
    const { client, frames } = makeClient('BTC');
    await s.handleCatchUp(client, '0', { fields: ['action_index'] }, 'req-1');
    return typesOf(frames, 'NEW_ACTION');
}

async function frozenWelcomeTest() {
    const clock = sinon.useFakeTimers();
    try {
        const db = makeDb();
        const frozen = {
            query:   sinon.stub().returns(new Promise(() => {})),
            release: sinon.spy(),
            destroy: sinon.spy()
        };
        db.pools = {
            BTC: {
                pool: { getConnection: sinon.stub().resolves(frozen) },
                config: { queryTimeout: 25 }
            }
        };
        db.getReplicaHaltStatus = sinon.stub().resolves(false);
        const s = new WebSocketServer({ explorer: { db, version: '1.0.0' }, broadcaster: null });
        const { client, frames } = makeClient('BTC');
        let settled = false;
        s.sendWelcome(client).then(() => { settled = true; });
        await clock.tickAsync(60);
        expect(settled).to.equal(true);
        const welcome = typesOf(frames, 'WELCOME')[0];
        expect(welcome.stale).to.equal(true);
        expect(welcome.data.latest_block_index).to.equal('0');
        expect(welcome.data.latest_action_index).to.equal('0');
    } finally {
        clock.restore();
    }
}

describe('WS frozen-replica freshness gate', function () {
    describe('WELCOME', function () {
        it('marks the handshake stale rather than withholding it', async function () {
            const s = makeServer(true);
            const { client, frames } = makeClient('BTC');
            await s.sendWelcome(client);
            const welcome = typesOf(frames, 'WELCOME')[0];
            expect(welcome, 'the handshake still arrives').to.not.be.undefined;
            expect(welcome.data.stale).to.equal(true);
        });

        it('omits the marker entirely when the tip is fresh', async function () {
            const s = makeServer(false);
            const { client, frames } = makeClient('BTC');
            await s.sendWelcome(client);
            const welcome = typesOf(frames, 'WELCOME')[0];
            expect(welcome.data).to.not.have.property('stale');
            expect(welcome.data.latest_block_index).to.equal('100');
        });

        it('carries the stale marker on the envelope, where every other frame carries it', async function () {
            const s = makeServer(true);
            const { client, frames } = makeClient('BTC');
            await s.sendWelcome(client);
            const welcome = typesOf(frames, 'WELCOME')[0];
            expect(welcome.stale).to.equal(true);
            expect(welcome.data.stale, 'the data copy stays for existing readers').to.equal(true);
        });

        it('omits the envelope marker when the tip is fresh', async function () {
            const s = makeServer(false);
            const { client, frames } = makeClient('BTC');
            await s.sendWelcome(client);
            expect(typesOf(frames, 'WELCOME')[0]).to.not.have.property('stale');
        });

        it('sends a fail-closed stale handshake when the database stops answering', frozenWelcomeTest);
    });

    describe('frame shape', function () {
        it('puts the stale marker at the top level of WELCOME, SNAPSHOT, replayed and COMPLETE frames alike', async function () {
            const s = makeServer(true, {
                getActionsSince: async () => [{ action_index: 7n, action: 'SEND', block_index: 5 }]
            });
            s.broadcaster = { passesFilter: () => true, applyFieldsProjection: (e) => e };
            const { client, frames } = makeClient('BTC');
            await s.sendWelcome(client);
            await s.sendSnapshots(client, [{ channel: 'address', address: 'addr1' }]);
            await s.handleCatchUp(client, '0', {}, 'req-1');
            const kinds = ['WELCOME', 'SNAPSHOT', 'NEW_ACTION', 'CATCH_UP_COMPLETE'];
            for (const kind of kinds) {
                const seen = typesOf(frames, kind);
                expect(seen, `${kind} was sent`).to.not.have.lengthOf(0);
                for (const f of seen) expect(f.stale, `${kind} top-level stale`).to.equal(true);
            }
        });
    });

});

describe('WS frozen-replica freshness gate', function () {

    describe('SNAPSHOT', function () {

        const subs = [{ channel: 'address', address: 'addr1' }, { channel: 'blocks' }];

        it('serves every snapshot marked stale when the tip is stale, rather than withholding it', async function () {
            const s = makeServer(true);
            const { client, frames } = makeClient('BTC');
            await s.sendSnapshots(client, subs);
            const snaps = typesOf(frames, 'SNAPSHOT');
            expect(snaps, 'the rows still go out').to.have.lengthOf(2);
            for (const f of snaps) expect(f.stale, 'but never unmarked as live').to.equal(true);
            expect(typesOf(frames, 'error')).to.have.lengthOf(0);
        });

        it('withholds every snapshot and says why under the fail-closed opt-in', async function () {
            const s = makeServer(true, { staleFailClosed: () => true });
            const { client, frames } = makeClient('BTC');
            await s.sendSnapshots(client, subs);
            expect(typesOf(frames, 'SNAPSHOT'), 'no stale balance goes out as live').to.have.lengthOf(0);
            const errs = typesOf(frames, 'error');
            expect(errs).to.have.lengthOf(1);
            expect(errs[0].data.code).to.equal('COIN_DATA_STALE');
        });

        it('still serves every snapshot, unmarked, when the tip is fresh', async function () {
            const s = makeServer(false);
            const { client, frames } = makeClient('BTC');
            await s.sendSnapshots(client, subs);
            const snaps = typesOf(frames, 'SNAPSHOT');
            expect(snaps).to.have.lengthOf(2);
            for (const f of snaps) expect(f).to.not.have.property('stale');
            expect(typesOf(frames, 'error')).to.have.lengthOf(0);
        });

        it('budgets the snapshot freshness probe through the WebSocket read gate', async function () {
            let staleCalls = 0;
            const s = makeServer(false, {
                isCoinTipStale: async () => { staleCalls++; return false; }
            });
            s.readGate = new ReadGate(1, 1000);
            const release = await s.readGate.acquire();
            const { client } = makeClient('BTC');

            const pending = s.sendSnapshots(client, [{ channel: 'blocks' }]);
            await Promise.resolve();
            expect(staleCalls).to.equal(0);
            expect(s.readGate.getStats()).to.include({ in_flight: 1, waiting: 1 });

            release();
            await pending;
            expect(staleCalls).to.equal(1);
            expect(s.readGate.getStats()).to.include({ in_flight: 0, waiting: 0 });
        });
    });

});

describe('WS frozen-replica freshness gate', function () {

    describe('CATCH_UP', function () {

        it('replays past a stale tip with every frame marked stale, so a short replay is not read as caught-up', async function () {
            const s = makeServer(true, {
                getActionsSince: async () => [{ action_index: 7n, action: 'SEND', block_index: 5 }]
            });
            // The replay runs each row through the live filter pipeline.
            s.broadcaster = { passesFilter: () => true, applyFieldsProjection: (e) => e };
            const { client, frames } = makeClient('BTC');
            await s.handleCatchUp(client, '0', {}, 'req-1');
            const replayed = typesOf(frames, 'NEW_ACTION');
            expect(replayed).to.have.lengthOf(1);
            expect(replayed[0].stale).to.equal(true);
            const complete = typesOf(frames, 'CATCH_UP_COMPLETE');
            expect(complete).to.have.lengthOf(1);
            expect(complete[0].stale).to.equal(true);
            expect(typesOf(frames, 'error')).to.have.lengthOf(0);
        });

        it('keeps the stale marker on a replayed frame narrowed by a fields filter', async function () {
            const frames = await replayWithFields(true);
            expect(frames).to.have.lengthOf(1);
            expect(frames[0].stale).to.equal(true);
            expect(Object.keys(frames[0].data)).to.deep.equal(['action_index']);
        });

        it('adds no stale marker to a fields-filtered replay when the tip is fresh', async function () {
            const frames = await replayWithFields(false);
            expect(frames).to.have.lengthOf(1);
            expect(frames[0]).to.not.have.property('stale');
        });

        it('refuses the replay with COIN_DATA_STALE under the fail-closed opt-in', async function () {
            const s = makeServer(true, { staleFailClosed: () => true });
            const { client, frames } = makeClient('BTC');
            await s.handleCatchUp(client, '0', {}, 'req-1');
            expect(typesOf(frames, 'CATCH_UP_COMPLETE'),
                'a short replay must not be reported as caught-up').to.have.lengthOf(0);
            const errs = typesOf(frames, 'error');
            expect(errs).to.have.lengthOf(1);
            expect(errs[0].data.code).to.equal('COIN_DATA_STALE');
            expect(errs[0].id).to.equal('req-1');
        });

    });

});

describe('WS frozen-replica freshness gate', function () {

    describe('CATCH_UP', function () {

        it('leaves the in-progress latch clear so a later request is not wedged', async function () {
            const s = makeServer(true);
            const { client } = makeClient('BTC');
            await s.handleCatchUp(client, '0', {}, 'req-1');
            expect(client.catchUpInProgress).to.not.equal(true);
        });

        it('still replays, unmarked, when the tip is fresh', async function () {
            const s = makeServer(false);
            const { client, frames } = makeClient('BTC');
            await s.handleCatchUp(client, '0', {}, 'req-1');
            const complete = typesOf(frames, 'CATCH_UP_COMPLETE');
            expect(complete).to.have.lengthOf(1);
            expect(complete[0]).to.not.have.property('stale');
            expect(typesOf(frames, 'error')).to.have.lengthOf(0);
        });

        it('rejects a malformed cursor before consulting the tip', async function () {
            let consulted = false;
            const s = makeServer(true, { isCoinTipStale: async () => { consulted = true; return true; } });
            const { client, frames } = makeClient('BTC');
            await s.handleCatchUp(client, 'abc', {}, 'req-1');
            expect(typesOf(frames, 'error')[0].data.code).to.equal('INVALID_PARAMS');
            expect(consulted).to.equal(false);
        });
    });

});

describe('WS frozen-replica freshness gate', function () {

    describe('gate probe', function () {

        it('fails open for a db double that has no isCoinTipStale, never throwing in a send path', async function () {
            const s = makeServer(true, { isCoinTipStale: undefined });
            delete s.explorer.db.isCoinTipStale;
            expect(await s.isCoinTipStale('BTC')).to.equal(false);
        });

        it('fails open rather than propagating a gate read error', async function () {
            const s = makeServer(true, { isCoinTipStale: async () => { throw new Error('pool down'); } });
            expect(await s.isCoinTipStale('BTC')).to.equal(false);
        });
    });

});

describe('WS frozen-replica freshness gate', function () {

    // A FROZEN replica emits nothing here (every emit is triggered by the tip
    // advancing), but one REPLAYING history from a snapshot advances while its
    // newest block_time is hours old, and pushed historical blocks as live frames.
    describe('ChangeDetector live feed', function () {

        function makeDetector(stale, failClosed) {
            const calls = { checkCoin: 0, mempool: 0 };
            const db = { isCoinTipStale: async () => stale };
            if (failClosed) db.staleFailClosed = () => true;
            const d = new ChangeDetector({ db, pollInterval: 1e9 });
            d.state = { BTC: {} };
            d.running = true;
            d.checkCoin           = async () => { calls.checkCoin++; };
            d.checkMempoolForCoin = async () => { calls.mempool++; };
            return { d, calls };
        }

        it('polls a stale coin normally and records it so Broadcaster can mark its frames', async function () {
            const { d, calls } = makeDetector(true);
            await Promise.all([d.poll(), d.pollMempool()]);
            expect(calls).to.deep.equal({ checkCoin: 1, mempool: 1 });
            expect(d.staleCoins.has('BTC')).to.equal(true);
        });

        it('clears the record once the coin is fresh again', async function () {
            const { d } = makeDetector(false);
            d.staleCoins.add('BTC');
            await d.poll();
            expect(d.staleCoins.has('BTC')).to.equal(false);
        });

        it('suppresses the whole poll for a stale coin under the fail-closed opt-in', async function () {
            const { d, calls } = makeDetector(true, true);
            await Promise.all([d.poll(), d.pollMempool()]);
            expect(calls).to.deep.equal({ checkCoin: 0, mempool: 0 });
        });

        it('polls normally when the tip is fresh', async function () {
            const { d, calls } = makeDetector(false);
            await Promise.all([d.poll(), d.pollMempool()]);
            expect(calls).to.deep.equal({ checkCoin: 1, mempool: 1 });
        });

        it('leaves the cursors untouched so the backlog emits once the tip catches up', async function () {
            const { d } = makeDetector(true);
            d.state.BTC = { initialized: true, blockIndex: 42, actionIndex: 7n };
            await d.poll();
            expect(d.state.BTC).to.deep.equal({ initialized: true, blockIndex: 42, actionIndex: 7n });
        });

        it('fails open for a db double with no isCoinTipStale', async function () {
            const d = new ChangeDetector({ db: {}, pollInterval: 1e9 });
            expect(await d.isCoinTipStale('BTC')).to.equal(false);
        });
    });
});
