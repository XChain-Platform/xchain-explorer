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
const { expect } = require('chai');
const sinon = require('sinon');
const WebSocketServer = require('../../../../src/ws/websocket_server.js');
const ReadGate = require('../../../../src/ws/websocket_server/read_gate.js');

function client(id) {
    return {
        id, coin: 'BTC', chain: 'BTC', network: 'mainnet',
        ws: { readyState: 1, bufferedAmount: 0, send: sinon.spy() },
        subscriptions: new Set(), catchUpInProgress: false, snapshotInProgress: false
    };
}

function tracker(delayMs) {
    let active = 0;
    let peak = 0;
    return {
        run: async (value) => {
            active++;
            peak = Math.max(peak, active);
            await new Promise(resolve => setTimeout(resolve, delayMs));
            active--;
            return value;
        },
        peak: () => peak
    };
}

describe('WebSocket database read gate', function () {
    it('bounds concurrent snapshot database reads across clients', async function () {
        const tracked = tracker(5);
        const db = { getTokenInfo: sinon.stub().callsFake(() => tracked.run({ tick: 'TOK' })) };
        const server = new WebSocketServer({ explorer: { db }, broadcaster: null, maxConcurrentReads: 1 });
        const clients = Array.from({ length: 5 }, (_, i) => client(i + 1));

        await Promise.all(clients.map(item =>
            server.sendSnapshots(item, [{ channel: 'token', tick: 'TOK' }])));

        expect(tracked.peak()).to.equal(1);
        expect(db.getTokenInfo.callCount).to.equal(5);
        expect(server.getStats().reads).to.include({ in_flight: 0, waiting: 0 });
    });

    it('bounds concurrent catch-up query phases across clients', async function () {
        const tracked = tracker(5);
        const db = {
            getMaxActionIndex: sinon.stub().callsFake(() => tracked.run(0)),
            getActionsSince: sinon.stub().callsFake(() => tracked.run([]))
        };
        const server = new WebSocketServer({ explorer: { db }, broadcaster: null, maxConcurrentReads: 1 });
        sinon.stub(server, 'getCoinInfo').returns({ chain: 'BTC', network: 'mainnet' });
        const clients = Array.from({ length: 5 }, (_, i) => client(i + 1));

        await Promise.all(clients.map((item, i) => server.handleCatchUp(item, '0', {}, 'r' + i)));

        expect(tracked.peak()).to.equal(1);
        expect(db.getMaxActionIndex.callCount).to.equal(5);
        expect(db.getActionsSince.callCount).to.equal(5);
        expect(server.getStats().reads).to.include({ in_flight: 0, waiting: 0 });
    });

    it('times out a bounded waiter and records a negative outcome', async function () {
        const gate = new ReadGate(1, 5);
        let release;
        const first = gate.run(() => new Promise(resolve => { release = resolve; }));
        await new Promise(resolve => setImmediate(resolve));
        const refused = gate.run(async () => 'unexpected').then(
            () => null,
            error => error
        );

        const error = await refused;
        expect(error).to.have.property('code', 'WS_READ_TIMEOUT');
        expect(gate.getStats()).to.include({ in_flight: 1, waiting: 0, timed_out: 1 });
        release('done');
        await first;
        expect(gate.getStats().in_flight).to.equal(0);
    });
});

function upgradeHarness(options) {
    const server = new WebSocketServer({ explorer: { db: {} }, broadcaster: null, ...options });
    sinon.stub(server, 'resolveCoin').returns({ chain: 'BTC', network: 'mainnet' });
    sinon.stub(server, 'sendWelcome');
    server.wss = {
        handleUpgrade(req, socket, head, done) {
            const ws = new EventEmitter();
            ws.readyState = 1;
            ws.bufferedAmount = 0;
            ws.send = sinon.spy();
            done(ws);
        },
        emit(name, ws, req, info) {
            if (name === 'connection') server.onConnection(ws, req, info);
        }
    };
    return server;
}

function upgrade(server, address) {
    const socket = { remoteAddress: address, write: sinon.spy(), destroy: sinon.spy() };
    server.handleUpgrade({ url: '/BTC/api/websocket', headers: {}, socket }, socket, Buffer.alloc(0));
    return socket;
}

describe('WebSocket connection limits', function () {
    afterEach(() => sinon.restore());

    it('groups IPv6 clients by /56 while keeping IPv4 keys separate', function () {
        const server = upgradeHarness({ maxConnections: 10, maxPerIp: 1 });

        expect(upgrade(server, '2001:db8:abcd:1200::1').write.called).to.equal(false);
        expect(upgrade(server, '2001:db8:abcd:12ff::2').write.firstCall.args[0]).to.include('429');
        expect(upgrade(server, '2001:db8:abcd:1300::1').write.called).to.equal(false);
        expect(upgrade(server, '198.51.100.1').write.called).to.equal(false);
        expect(upgrade(server, '198.51.100.2').write.called).to.equal(false);
    });

    it('refuses above the total cap and admits a replacement after close', function () {
        const server = upgradeHarness({ maxConnections: 2, maxPerIp: 5 });
        upgrade(server, '198.51.100.1');
        upgrade(server, '198.51.100.2');

        const refused = upgrade(server, '198.51.100.3');
        expect(refused.write.firstCall.args[0]).to.include('503');
        expect(server.clients.size).to.equal(2);
        expect(server.getStats().connections.shed).to.equal(1);

        server.onClose(server.clients.values().next().value);
        expect(upgrade(server, '198.51.100.3').write.called).to.equal(false);
        expect(server.clients.size).to.equal(2);
    });
});
