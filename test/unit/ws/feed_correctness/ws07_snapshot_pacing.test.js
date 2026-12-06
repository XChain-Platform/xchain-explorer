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
 *
 * WS-07: SNAPSHOT fan-out pacing. One subscribe with snapshot:true draws
 * bounded SNAPSHOT frames for each entity. Outside a replay the fan-out waits
 * for the socket to drain before each read and before it ends; during a replay
 * it waits for the replay to flush the
 * reply queue. An honest slow link gets every SNAPSHOT and the pong for a ping
 * sent meanwhile, while a client that stops reading or floods requests during
 * the fan-out is still shed with 4008.
 *
 ********************************************************************/

'use strict';

const EventEmitter = require('events');
const sinon        = require('sinon');
const { expect }   = require('chai');

const WebSocketServer = require('../../../../src/ws/websocket_server.js');
const Broadcaster     = require('../../../../src/ws/broadcaster.js');
const { chainDb, feed, connect, actionIndexes } = require('./support/chain.js');

const CAP = 65536;

// Balances that make one address SNAPSHOT about 100 KB, past the cap on its own.
function balances() {
    const rows = [];
    for (let i = 0; i < 2000; i++) rows.push({ tick: 'TOKEN' + i, amount: '123456789.12345678' });
    return rows;
}

function balancePager(rows) {
    return async (config, address, cursor, ceiling) => {
        await sleep(3);
        const start = Number(cursor || 0);
        const end = Math.min(Number(ceiling), start + 100);
        const balances = rows.slice(start, end);
        return { balances, nextCursor: String(start + balances.length),
            done: start + balances.length >= Number(ceiling) };
    };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// A server on the real Broadcaster cap, with address reads that take a few ms each.
function harness(options) {
    const rows = balances();
    const db = {
        getMaxActionIndex:  async () => { await sleep(3); return 100; },
        getAddressBalances: async () => { await sleep(3); return rows; },
        getAddressBalanceCeiling: async () => String(rows.length),
        getAddressBalancesPage: balancePager(rows)
    };
    const server = new WebSocketServer({ explorer: { db }, broadcaster: null, ...(options || {}) });
    server.isCoinTipStale = async () => false;
    server.broadcaster = new Broadcaster({ wsServer: server, changeDetector: new EventEmitter(), maxBackpressure: CAP });
    const client = {
        id: 1, coin: 'BTC', chain: 'BTC', network: 'mainnet',
        subscriptions: new Set(), snapshotInProgress: false, catchUpInProgress: false,
        ws: { readyState: 1, bufferedAmount: 0, send: null, close: sinon.spy() }
    };
    client.ws.send = sinon.spy((data) => { client.ws.bufferedAmount += data.length; });
    server.clients.set(client.id, client);
    return { server, client };
}

const message = (server, client, body) => server.onMessage(client, Buffer.from(JSON.stringify(body)));

function frames(client, type) {
    return client.ws.send.getCalls().map((c) => JSON.parse(c.args[0])).filter((m) => m.type === type);
}

function expectBoundedSnapshots(client) {
    const snapshots = frames(client, 'SNAPSHOT');
    expect(snapshots.length).to.be.greaterThan(0);
    expect(snapshots.every((frame) => Buffer.byteLength(JSON.stringify(frame)) < CAP)).to.equal(true);
    expect(client.ws.bufferedAmount).to.be.lessThan(2 * CAP);
}

function subscribeAddresses(server, client, count) {
    const addresses = [];
    for (let i = 0; i < count; i++) addresses.push('addr' + i);
    message(server, client, { action: 'subscribe', channels: ['address'], params: { addresses, snapshot: true }, id: 's' });
}

// Waits until the fan-out has released its latch or the socket was shed.
async function fanoutSettled(client) {
    const until = Date.now() + 5000;
    while ((client.snapshotInProgress && !client.ws.close.called) && Date.now() < until) await sleep(10);
}

// A slow link that drains 2 KB every 5 ms; `onBackedUp` runs once, the first time a
// frame leaves the socket over the cap.
async function slowFanout(server, client, count, onBackedUp) {
    let fired = false;
    const write = client.ws.send;
    client.ws.send = sinon.spy((data) => {
        write(data);
        if (!fired && client.ws.bufferedAmount > CAP) {
            fired = true;
            if (onBackedUp) setTimeout(() => onBackedUp(), 1);
        }
    });
    const drain = setInterval(() => { client.ws.bufferedAmount = Math.max(0, client.ws.bufferedAmount - 2048); }, 5);
    subscribeAddresses(server, client, count);
    await fanoutSettled(client);
    clearInterval(drain);
    return fired;
}

describe('WS-07: honest SNAPSHOT fan-out on a slow link outside a replay', function () {
    afterEach(() => sinon.restore());

    it('delivers two over-cap address SNAPSHOTs without shedding the client', async function () {
        const { server, client } = harness();
        const fired = await slowFanout(server, client, 2);

        expect(fired).to.equal(true);
        expect(client.ws.close.called).to.equal(false);
        const snapshots = frames(client, 'SNAPSHOT');
        expect([...new Set(snapshots.map((m) => m.data.address))]).to.deep.equal(['addr0', 'addr1']);
        expect(snapshots.every((m) => Buffer.byteLength(JSON.stringify(m)) < CAP)).to.equal(true);
        expect(snapshots.filter((m) => m.data.address === 'addr0')
            .flatMap((m) => m.data.balances)).to.deep.equal(balances());
        expect(client.snapshotInProgress).to.equal(false);
    });

    it('answers a ping sent while the fan-out is over the cap', async function () {
        const { server, client } = harness();
        const fired = await slowFanout(server, client, 2, () => message(server, client, { action: 'ping', id: 'hb' }));

        expect(fired).to.equal(true);
        expect(client.ws.close.called).to.equal(false);
        expect(frames(client, 'SNAPSHOT').length).to.be.greaterThan(2);
        expect(frames(client, 'SNAPSHOT')
            .every((m) => Buffer.byteLength(JSON.stringify(m)) < CAP)).to.equal(true);
        expect(frames(client, 'pong')).to.have.lengthOf(1);
        expect(client.deferredReplies === undefined || client.deferredReplies.frames.length === 0).to.equal(true);
    });
});

describe('WS-07: SNAPSHOT fan-out during a replay on a slow link', function () {
    afterEach(() => sinon.restore());

    // One subscribe carrying both snapshot:true and a replay cursor, so the fan-out runs
    // while the replay holds its latch. The sub-cap chunks together pass four caps.
    it('delivers every over-cap SNAPSHOT and completes the replay without shedding', async function () {
        const db = chainDb();
        db.commit(10, 10);
        const rows = balances().slice(0, 200);
        db.getAddressBalances = async () => { await sleep(3); return rows; };
        db.getAddressBalanceCeiling = async () => String(rows.length);
        db.getAddressBalancesPage = balancePager(rows);
        const { s, detector } = feed(db);
        await detector.checkCoin('BTC');
        s.isCoinTipStale = async () => false;
        const client = connect(s, 1);
        client.ws.send = sinon.spy((data) => { client.ws.bufferedAmount += data.length; });
        const drain = setInterval(() => { client.ws.bufferedAmount = Math.max(0, client.ws.bufferedAmount - 2048); }, 5);
        s.handleSubscribe(client, { action: 'subscribe', channels: ['actions', 'address'],
            params: { addresses: ['addr0', 'addr1', 'addr2'], snapshot: true, since_action_index: '50' }, id: 'c' });
        const until = Date.now() + 5000;
        while ((client.catchUpInProgress || client.snapshotInProgress) && !client.ws.close.called && Date.now() < until) await sleep(10);
        clearInterval(drain);

        expect(client.ws.close.called).to.equal(false);
        const snapshots = frames(client, 'SNAPSHOT');
        expect([...new Set(snapshots.map((m) => m.data.address))]).to.deep.equal(['addr0', 'addr1', 'addr2']);
        const sizes = snapshots.map((m) => Buffer.byteLength(JSON.stringify(m)));
        expect(Math.max(...sizes)).to.be.lessThan(4096);
        expect(sizes.reduce((a, b) => a + b, 0)).to.be.greaterThan(4 * 4096);
        expect(actionIndexes(client)).to.have.lengthOf(50);
        expect(frames(client, 'CATCH_UP_COMPLETE')).to.have.lengthOf(1);
    });
});

describe('WS-07: abusive clients during a SNAPSHOT fan-out', function () {
    afterEach(() => sinon.restore());

    it('sheds a client that stops reading once the fan-out drain window passes', async function () {
        const { server, client } = harness({ catchUpDrainMs: 100 });
        subscribeAddresses(server, client, 3);
        await fanoutSettled(client);

        expect(client.ws.close.calledOnceWithExactly(4008, 'backpressure')).to.equal(true);
        expectBoundedSnapshots(client);
    });

    it('sheds a client that floods requests while its fan-out is backed up, sending none of the replies', async function () {
        const { server, client } = harness({ catchUpDrainMs: 5000 });
        subscribeAddresses(server, client, 2);
        const until = Date.now() + 2000;
        while (client.ws.bufferedAmount <= CAP && Date.now() < until) await sleep(5);
        const before = client.ws.send.callCount;

        // Floods until the queued replies pass the queue's bound of four caps.
        let flooded = 0;
        while (flooded < 10000 && !client.ws.close.called) message(server, client, { action: 'ping', id: 'p' + flooded++ });

        expect(flooded).to.be.greaterThan(1000);
        expect(client.ws.send.callCount).to.equal(before);
        expect(client.ws.close.calledOnceWithExactly(4008, 'backpressure')).to.equal(true);
        expect(client.deferredReplies).to.equal(undefined);
        const settled = Date.now() + 2000;
        while (client.snapshotInProgress && Date.now() < settled) await sleep(10);
        expect(client.snapshotInProgress).to.equal(false);
        expectBoundedSnapshots(client);
    });
});
