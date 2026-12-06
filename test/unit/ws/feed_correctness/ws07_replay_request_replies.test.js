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
 * WS-07: request replies during a backed-up replay. A replay may run past the
 * backpressure cap within a row and wait at the next row's start, so a reply
 * drawn meanwhile waits in the client's reply queue and goes out at a row
 * boundary: an honest ping or resubscribe burst gets its replies late and the
 * replay still completes. A client that floods requests while backed up is
 * shed once the queue reaches its bound. The CATCH_UP_COMPLETE waits for the
 * socket to drain after the last row, and a rollback that lands during that
 * wait still withholds it.
 *
 ********************************************************************/

'use strict';

const sinon      = require('sinon');
const { expect } = require('chai');
const { chainDb, feed, connect, frames, sent, actionIndexes, subscribe, settle } = require('./support/chain.js');

async function seeded(options) {
    const db = chainDb();
    db.commit(10, 10);
    const { s, detector } = feed(db, options);
    await detector.checkCoin('BTC');
    return { db, s, detector };
}

const message = (s, client, body) => s.onMessage(client, Buffer.from(JSON.stringify(body)));

// A slow link that drains 2 KB every 5 ms; `onBackedUp` runs once, the first time a
// frame leaves the socket over the cap, which is mid-row or at a row-start drain wait.
async function slowReplay(s, client, onBackedUp) {
    let fired = false;
    client.ws.send = sinon.spy((data) => {
        client.ws.bufferedAmount += data.length;
        if (!fired && client.ws.bufferedAmount > s.broadcaster.maxBackpressure) {
            fired = true;
            setTimeout(() => onBackedUp(), 1);
        }
    });
    const drain = setInterval(() => { client.ws.bufferedAmount = Math.max(0, client.ws.bufferedAmount - 2048); }, 5);
    subscribe(s, client, ['actions'], { since_action_index: '50' }, 'c');
    const until = Date.now() + 5000;
    while (!frames(client, 'CATCH_UP_COMPLETE').length && !client.ws.close.called && Date.now() < until) {
        await new Promise((r) => setTimeout(r, 10));
    }
    clearInterval(drain);
    return fired;
}

// A replay over the cap on a socket that never drains, waiting at a row start.
async function stalledReplay() {
    const { s } = await seeded({ catchUpDrainMs: 5000 });
    const client = connect(s, 1);
    client.ws.send = sinon.spy((data) => { client.ws.bufferedAmount += data.length; });
    subscribe(s, client, ['actions'], { since_action_index: '50' }, 'c');
    await settle();
    expect(client.catchUpInProgress).to.equal(true);
    expect(client.ws.bufferedAmount).to.be.greaterThan(s.broadcaster.maxBackpressure);
    return { s, client, before: client.ws.send.callCount };
}

// Ends a stalled replay's drain wait so no timer outlives the test.
function release(client) {
    client.ws.readyState = 3;
}

describe('WS-07: honest request replies during a backed-up replay', function () {
    afterEach(() => sinon.restore());

    it('answers a ping sent while the replay is over the cap, and still completes the replay', async function () {
        const { s } = await seeded();
        const client = connect(s, 1);
        const fired = await slowReplay(s, client, () => message(s, client, { action: 'ping', id: 'hb' }));

        expect(fired).to.equal(true);
        expect(client.ws.close.called).to.equal(false);
        expect(actionIndexes(client)).to.have.lengthOf(50);
        expect(frames(client, 'CATCH_UP_COMPLETE')).to.have.lengthOf(1);
        expect(frames(client, 'pong')).to.have.lengthOf(1);
    });

    it('answers a resubscribe burst sent while the replay is over the cap, in arrival order', async function () {
        const { s } = await seeded();
        const client = connect(s, 1);
        const ids = [];
        const fired = await slowReplay(s, client, () => {
            for (let i = 0; i < 20; i++) {
                ids.push('r' + i);
                message(s, client, { action: 'subscribe', channels: ['address'], params: { address: 'addr' + i }, id: 'r' + i });
            }
        });

        expect(fired).to.equal(true);
        expect(client.ws.close.called).to.equal(false);
        expect(actionIndexes(client)).to.have.lengthOf(50);
        expect(frames(client, 'CATCH_UP_COMPLETE')).to.have.lengthOf(1);
        expect(frames(client, 'SUBSCRIBED').map((m) => m.id).filter((id) => id !== 'c')).to.deep.equal(ids);
        expect(client.deferredReplies).to.equal(undefined);
    });
});

describe('WS-07: request floods during a backed-up replay', function () {
    afterEach(() => sinon.restore());

    it('sheds a client that floods requests while the replay is backed up, sending none of the replies', async function () {
        const { s, client, before } = await stalledReplay();

        for (let i = 0; i < 400; i++) message(s, client, { action: 'ping', id: 'p' + i });

        expect(client.ws.send.callCount).to.equal(before);
        expect(client.ws.close.calledOnceWithExactly(4008, 'backpressure')).to.equal(true);
        expect(client.deferredReplies).to.equal(undefined);
        release(client);
    });

    it('does not buffer RATE_LIMITED refusals while the replay is backed up', async function () {
        const { s, client, before } = await stalledReplay();
        client.msgCount = 1000;

        for (let i = 0; i < 400; i++) message(s, client, { action: 'ping', id: 'q' + i });

        expect(sent(client).slice(before)).to.have.lengthOf(0);
        expect(client.ws.close.calledOnceWithExactly(4008, 'backpressure')).to.equal(true);
        release(client);
    });
});

describe('WS-07: the drain wait before CATCH_UP_COMPLETE', function () {
    afterEach(() => sinon.restore());

    it('drains after the final row before sending CATCH_UP_COMPLETE', async function () {
        const { s } = await seeded({ catchUpDrainMs: 60 });
        const client = connect(s, 1);
        subscribe(s, client, ['actions'], {}, 'initial');
        await settle();
        client.ws.bufferedAmount = s.broadcaster.maxBackpressure - 10;
        client.ws.send = sinon.spy((data) => { client.ws.bufferedAmount += data.length; });

        await s.handleCatchUp(client, '99', {}, 'catch-up', ['BTC:actions']);

        expect(actionIndexes(client)).to.deep.equal(['100']);
        expect(client.ws.close.calledWith(4008, 'backpressure')).to.equal(true);
        expect(frames(client, 'CATCH_UP_COMPLETE')).to.have.lengthOf(0);
    });

    it('sends no CATCH_UP_COMPLETE when a rollback lands during the final drain wait', async function () {
        const { db, s, detector, client, done } = await finalDrainWait();
        await rollBack(db, detector);
        client.ws.bufferedAmount = 0;
        await done;

        expect(frames(client, 'CATCH_UP_COMPLETE')).to.have.lengthOf(0);
        expect(frames(client, 'error').map((m) => m.data.code)).to.include('CATCH_UP_REORGED');
        expect(s.clients.get(1).catchUpInProgress).to.equal(false);
    });

    it('sends no CATCH_UP_COMPLETE when a reply flushed at the final boundary leaves the socket over the cap', async function () {
        const { db, s, detector, client, done } = await finalDrainWait();
        message(s, client, { action: 'ping', id: 'hb' });
        // Under the cap by less than the pong: the flush puts the socket back over it.
        client.ws.bufferedAmount = s.broadcaster.maxBackpressure - 10;
        await new Promise((r) => setTimeout(r, 60));
        expect(frames(client, 'pong')).to.have.lengthOf(1);
        await rollBack(db, detector);
        client.ws.bufferedAmount = 0;
        await done;

        expect(frames(client, 'CATCH_UP_COMPLETE')).to.have.lengthOf(0);
        expect(frames(client, 'error').map((m) => m.data.code)).to.include('CATCH_UP_REORGED');
    });
});

// A replay waiting at its final boundary on a socket over the cap. The key's replay
// ceiling is 100, so a cursor of 105 reads no rows and its COMPLETE would vouch for 105.
async function finalDrainWait() {
    const { db, s, detector } = await seeded({ catchUpDrainMs: 5000 });
    const client = connect(s, 1);
    subscribe(s, client, ['actions'], {}, 'initial');
    await settle();
    db.commit(2, 10);
    await detector.checkCoin('BTC');
    client.ws.bufferedAmount = s.broadcaster.maxBackpressure + 1;
    client.ws.send = sinon.spy((data) => { client.ws.bufferedAmount += data.length; });
    const done = s.handleCatchUp(client, '105', {}, 'catch-up', ['BTC:actions']);
    await settle();
    expect(client.catchUpInProgress).to.equal(true);
    return { db, s, detector, client, done };
}

// Rolls the chain back below the replay's cursor and lets the live detector announce it.
async function rollBack(db, detector) {
    db.rollbackTo(10);
    db.epoch = 1;
    db.commit(1, 10);
    db.reorgVerdict = true;
    await detector.checkCoin('BTC');
}
