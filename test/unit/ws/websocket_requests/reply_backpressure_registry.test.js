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
 * Every request reply respects the socket backpressure cap. The client
 * actions come from the production dispatch table in
 * src/ws/websocket_server/subscriptions.js, read by loading that module with
 * a recording Map, so an action added there is driven here with no test
 * edit. Each action, and each refusal the dispatcher answers (malformed JSON,
 * a missing action, an unknown action, the rate limit), is sent to a client
 * whose socket already holds more than the cap and never drains; no further
 * byte may be handed to that socket.
 *
 ********************************************************************/

'use strict';

const fs         = require('fs');
const path       = require('path');
const Module     = require('module');
const sinon      = require('sinon');
const { expect } = require('chai');
const { chainDb, feed, connect } = require('../feed_correctness/support/chain.js');

const SUBSCRIPTIONS = path.resolve(__dirname, '../../../../src/ws/websocket_server/subscriptions.js');
const FRAMES_PER_MEMBER = 400;

// Compiles a private copy of the subscriptions part with a recording Map and
// returns the keys of the one top-level table whose values are all handlers.
function dispatchedActions() {
    const RealMap = global.Map;
    const made = [];
    global.Map = class RecordingMap extends RealMap {
        constructor(entries) { super(entries); made.push(this); }
    };
    const copy = new Module(SUBSCRIPTIONS, module);
    copy.filename = SUBSCRIPTIONS;
    copy.paths = Module._nodeModulePaths(path.dirname(SUBSCRIPTIONS));
    try {
        copy._compile(fs.readFileSync(SUBSCRIPTIONS, 'utf8'), SUBSCRIPTIONS);
    } finally {
        global.Map = RealMap;
    }
    const tables = made.filter((m) => m.size > 0 && [...m.values()].every((v) => typeof v === 'function'));
    expect(tables, 'one action dispatch table').to.have.length(1);
    return [...tables[0].keys()];
}

// Each member is one inbound frame body: every dispatched action, then the
// refusals the dispatcher writes before or instead of a handler. Paced members
// arrive under the message rate so each frame reaches its handler; the
// rate-limit member arrives in one burst.
function members() {
    const out = dispatchedActions().map((action) => ({
        name: 'action ' + action, paced: true,
        body: JSON.stringify({ action, id: 'r', channels: ['blocks'], params: {} })
    }));
    out.push({ name: 'malformed JSON', paced: true, body: '{"action":' });
    out.push({ name: 'missing action', paced: true, body: JSON.stringify({ id: 'r' }) });
    out.push({ name: 'unknown action', paced: true, body: JSON.stringify({ action: 'no_such_action', id: 'r' }) });
    out.push({ name: 'unregistered action', paced: true, body: JSON.stringify({ action: 'zside', id: 'r' }) });
    out.push({ name: 'rate limit', paced: false, body: JSON.stringify({ action: 'ping', id: 'r' }) });
    return out;
}

// A client whose socket already holds more than the cap and never drains; close
// and terminate leave the OPEN state the way a real socket does.
function backedUpClient(s, id) {
    const client = connect(s, id);
    const cap = s.broadcaster.maxBackpressure;
    client.ws.bufferedAmount = cap + 1;
    client.ws.send = (data) => { client.ws.bufferedAmount += Buffer.byteLength(String(data)); };
    client.ws.close = () => { client.ws.readyState = 2; };
    client.ws.terminate = () => { client.ws.readyState = 3; };
    return client;
}

async function settle() { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); }

describe('explorer request replies respect the backpressure cap for every dispatched action', function () {
    this.timeout(20000);

    it('reads a non-empty action table from the production dispatcher', function () {
        const actions = dispatchedActions();
        expect(actions).to.include('ping');
        expect(actions.length).to.be.at.least(1);
    });

    it('never queues unbounded reply bytes on a socket that stops reading', async function () {
        let id = 0;
        for (const member of members()) {
            const clock = sinon.useFakeTimers({ now: 1000000, toFake: ['Date'] });
            try {
                const db = chainDb();
                db.commit(2, 1);
                const { s } = feed(db);
                const cap = s.broadcaster.maxBackpressure;
                const client = backedUpClient(s, ++id);
                const start = client.ws.bufferedAmount;
                for (let i = 0; i < FRAMES_PER_MEMBER; i++) {
                    if (member.paced) clock.tick(Math.ceil(1000 / s.maxMsgPerSec) + 1);
                    s.onMessage(client, Buffer.from(member.body));
                    if (i % 50 === 0) await settle();
                }
                await settle();
                const queued = client.ws.bufferedAmount - start;
                expect(queued, member.name + ' queued ' + queued + ' bytes on a socket already past its '
                    + cap + ' byte cap').to.equal(0);
            } finally {
                clock.restore();
            }
        }
    });
});
