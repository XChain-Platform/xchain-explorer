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
 * XChain Explorer - WebSocket Server: reply queue
 *
 * Request replies a client draws while its catch-up replay holds the latch
 * and its socket is past the live feed's backpressure cap. Outside a replay
 * an over-cap reply sheds the client with 4008, as the live fan-out does.
 * Inside one, the replay may legitimately run past the cap within a row and
 * wait for the socket to drain at the next row's start, and a shed there would
 * make an honest client reconnect and replay from the same cursor forever. So
 * the reply waits in a per-client queue instead, and only the replay sends it:
 * at each row boundary once the socket is under the cap (replayBoundary), and
 * once more before the replay releases its latch (drainReplies), which always
 * leaves the queue empty. Queued bytes stop at a small multiple of the same
 * cap (QUEUE_CAPS), the first queued frame always admitted, so a client that
 * floods requests mid-replay is shed instead of growing the queue.
 *
 * A SNAPSHOT fan-out is the other producer that answers one request with many
 * frames. Address balances use bounded pages and frames below the cap. The
 * fan-out paces the socket while it holds its own latch: before each read it
 * waits for the queue to empty and the socket to drain (pacedBoundary). Before
 * it releases the latch it makes that wait once more, so an honest slow link
 * gets every SNAPSHOT and any ping it sends meanwhile instead of a 4008. While
 * a replay holds the latch the replay owns the socket and the queue, so the
 * fan-out only waits, with no clock of its own, until the replay has flushed
 * the queue. Each SNAPSHOT then goes out or queues alone behind the replay's
 * next flush.
 *
 * Plain functions over the server; `server` is the WebSocketServer.
 *
 ********************************************************************/

'use strict';

// Module-scope logger, not the server's own log() method (see websocket_server.js).
const { getLogger } = require('../../observability');
const log = getLogger();

// The cap check and the bounded drain wait a replay makes at each row's start.
const { replayBackedUp, replayDrained, DRAIN_POLL_MS } = require('./catch_up_gates.js');

function queuedReplies(client) {
    const queue = client.deferredReplies;
    return queue !== undefined && queue.frames.length > 0;
}

// Whether a reply waits in the queue instead of going out now: only while a replay or a
// SNAPSHOT fan-out holds its latch, once the socket is over the cap or earlier replies
// wait (keeping reply order).
function defersReply(server, client) {
    if (!client.catchUpInProgress && !client.snapshotInProgress) return false;
    return queuedReplies(client) || replayBackedUp(server, client);
}

// How many backpressure caps of replies the queue holds. One full burst of honest requests
// (messageBurst frames, at most maxSubscriptions SUBSCRIBED replies each carrying a
// filter echo from a frame capped at maxMessageSize) stays under it at the default cap.
const QUEUE_CAPS = 4;

// Queues one serialized reply, and answers false after shedding a client whose queued
// bytes would pass the queue's bound. A client already shed queues nothing more. A
// `drained` SNAPSHOT is admitted uncounted: its fan-out waits for the queue to empty
// before its next read, so at most one such frame is ever queued.
function queueReply(server, client, data, drained) {
    if (client.backpressureClosing) return false;
    if (!client.deferredReplies) client.deferredReplies = { frames: [], bytes: 0 };
    const queue = client.deferredReplies;
    const counted = !drained;
    const bound = QUEUE_CAPS * server.broadcaster.maxBackpressure;
    if (counted && queue.frames.length > 0 && queue.bytes + data.length > bound) {
        log.warn('WS_DEFERRED_REPLIES_OVERFLOW', { client: client.id, coin: client.coin,
            queued: queue.frames.length, bytes: queue.bytes });
        clearReplies(client);
        server.broadcaster.shedBackedUpClient(client);
        return false;
    }
    queue.frames.push({ data, counted });
    if (counted) queue.bytes += data.length;
    return true;
}

function clearReplies(client) {
    delete client.deferredReplies;
}

// Sends queued replies in arrival order while the socket is open and under the cap, and
// answers whether the queue is empty. A closed socket drops what is left.
function flushReplies(server, client) {
    const queue = client.deferredReplies;
    if (!queue) return true;
    while (queue.frames.length > 0 && !replayBackedUp(server, client)) {
        if (client.ws.readyState !== 1) break;
        const { data, counted } = queue.frames.shift();
        if (counted) queue.bytes -= data.length;
        try {
            client.ws.send(data);
        } catch (e) {
            // Connection may have closed between check and send
        }
    }
    if (client.ws.readyState !== 1) clearReplies(client);
    return !client.deferredReplies || client.deferredReplies.frames.length === 0;
}

// A replay's row boundary: waits for a backed-up socket to drain, sheds it and answers
// false when it does not, then sends the replies queued meanwhile ahead of the next row.
// The `last` boundary repeats until the queue is empty and the socket is under the cap,
// so the CATCH_UP_COMPLETE after it goes out in the same turn as its rollback check.
async function replayBoundary(server, client, last) {
    let settled;
    do {
        if (replayBackedUp(server, client) && !await replayDrained(server, client)) {
            server.broadcaster.shedBackedUpClient(client);
            return false;
        }
        settled = flushReplies(server, client) && !replayBackedUp(server, client);
    } while (last && !settled);
    return true;
}

// Sends every queued reply, waiting on the socket as a row boundary does and shedding it
// when it does not drain, then releases the replay latch in the same turn the queue is
// cleared, so no reply is queued after the last flush. Never throws, since the replay's
// caller does not await it.
async function drainReplies(server, client) {
    try {
        while (!flushReplies(server, client)) {
            if (!await replayDrained(server, client)) {
                server.broadcaster.shedBackedUpClient(client);
                break;
            }
        }
    } catch (e) {
        log.warn('WS_DEFERRED_REPLIES_FAILED', { client: client.id, err: e.message });
    } finally {
        clearReplies(client);
        client.catchUpInProgress = false;
    }
}

// Whether a SNAPSHOT fan-out must wait before its next read or before it releases its
// latch: the socket is open and not shed, and replies wait, or, outside a replay, the
// socket is over the cap.
function pacingOwed(server, client) {
    if (client.backpressureClosing || !client.ws || client.ws.readyState !== 1) return false;
    return queuedReplies(client) || (!client.catchUpInProgress && replayBackedUp(server, client));
}

// A SNAPSHOT fan-out's frame boundary. Outside a replay it sends the replies queued behind
// it and waits until the queue is empty and the socket is under the cap, within the replay
// drain window (catchUpDrainMs), shedding the client when it does not drain. While a replay
// holds the latch it only waits for the replay to flush the queue, sending nothing and
// shedding nothing, since the replay's own row-start wait sheds a socket that stalls; the
// drain window restarts once the replay ends. Answers whether the fan-out may go on.
async function pacedBoundary(server, client) {
    let started = Date.now();
    while (pacingOwed(server, client)) {
        if (client.catchUpInProgress) {
            started = Date.now();
        } else {
            if (flushReplies(server, client) && !replayBackedUp(server, client)) break;
            if (Date.now() - started > server.catchUpDrainMs) {
                clearReplies(client);
                server.broadcaster.shedBackedUpClient(client);
                return false;
            }
        }
        await new Promise((resolve) => setTimeout(resolve, DRAIN_POLL_MS));
    }
    return client.ws.readyState === 1 && !client.backpressureClosing;
}

module.exports = { defersReply, queueReply, flushReplies, replayBoundary, drainReplies, pacingOwed, pacedBoundary };
