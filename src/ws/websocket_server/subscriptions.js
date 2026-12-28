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
 * XChain Explorer - WebSocket Server: client messages and subscriptions
 *
 * The inbound side of a connection: the per-client message rate limit, JSON
 * parsing, the action dispatch table, and the subscribe, unsubscribe and
 * list_subscriptions handlers with the confirmation frames each one sends.
 *
 * HOW THIS ATTACHES
 *
 * The methods are authored as a class body and exported as that class's
 * prototype, so websocket_server.js can copy them onto WebSocketServer.prototype
 * verbatim. Nothing here is ever instantiated: `this` is the WebSocketServer
 * instance at call time, exactly as it was when these methods sat inline.
 *
 ********************************************************************/

'use strict';

// Module-scope logger, not the server's own log() method (see websocket_server.js).
const { getLogger } = require('../../observability');
const log = getLogger();
const { carriesActions } = require('../broadcaster/action_routes.js');

// The client actions and the handler each one runs. A Map rather than an object
// literal so an action named after an Object.prototype member ('constructor',
// 'toString') falls through to the unknown-action refusal instead of calling
// the inherited function.
const ACTION_HANDLERS = new Map([
    ['ping', (server, client) => {
        server.send(client, {
            type:      'pong',
            timestamp: Date.now(),
            data:      {}
        });
    }],
    ['subscribe',          (server, client, msg) => { server.handleSubscribe(client, msg); }],
    ['unsubscribe',        (server, client, msg) => { server.handleUnsubscribe(client, msg); }],
    ['list_subscriptions', (server, client, msg) => { server.handleListSubscriptions(client, msg); }]
]);

// The most messages a connection may send at once before the sustained rate applies:
// one full resubscribe (every subscription it may hold, plus a catch-up and a ping),
// and never less than one second's worth. A reconnecting client sends its whole
// subscription list in one tick, and a client older than the RATE_LIMITED request id
// reads a refusal of its catch-up subscribe as final, so a bucket that held only the
// per-second rate made every client with more than that many subscriptions lose part
// of its feed on each reconnect.
function messageBurst(server) {
    return Math.max(server.maxMsgPerSec, server.channelManager.maxSubscriptions + 2);
}

// Charges one message to the client's bucket and answers whether it is now over
// the server's burst allowance, the bucket draining at the per-second rate.
function overRateLimit(server, client) {
    // Rate limiting: sliding window via continuous decay (leaky bucket).
    // The count drains at maxMsgPerSec per second instead of resetting on a
    // 1s boundary, so a burst straddling a window edge cannot double the
    // effective rate the way the old tumbling reset allowed.
    const now     = Date.now();
    const elapsed = now - client.msgLastRefill;
    if (elapsed > 0) {
        client.msgCount = Math.max(0, client.msgCount - (elapsed / 1000) * server.maxMsgPerSec);
        client.msgLastRefill = now;
    }
    client.msgCount++;
    return client.msgCount > messageBurst(server);
}

// The filter names a subscribe request sent that no event this server produces
// can ever match, or null when it sent none.
function ignoredFiltersFor(channels, params) {
    // Both names stay accepted for compatibility but are never delivery filters.
    // `ticks` is reported only when an actions subscription tried to use it that
    // way; on token it is the entity list and was honored while resolving keys.
    const ignored = [];
    if (params.statuses) ignored.push('statuses');
    if (params.ticks && channels.includes('actions')) ignored.push('ticks');
    return ignored.length ? ignored : null;
}

// The SUBSCRIBED confirmation frame for one subscribed entity.
function subscribedFrame(sub, filter, ignoredFilters, msg) {
    // 'statuses' and 'ticks' are deliberately not echoed here as ACTIVE filters:
    // confirming either back would let a client rely on a no-op. See the WELCOME
    // features note and the matching omission in ChannelManager.getSubscriptionList
    // (SUBSCRIPTION_LIST). Both are surfaced separately via `ignored_filters`.
    const activeFilters = {
        types:    filter.types    ? [...filter.types]    : null,
        fields:   filter.fields   ? [...filter.fields]   : null,
        once:     filter.once
    };
    const confirmation = {
        type:      'SUBSCRIBED',
        timestamp: Date.now(),
        data: {
            channel: sub.channel,
            // `filters` is the canonical key, shared with SUBSCRIPTION_LIST so a
            // client reads one key path across both frames. `active_filters` is a
            // deprecated alias kept for existing consumers.
            filters:        activeFilters,
            active_filters: activeFilters
        }
    };
    if (ignoredFilters) confirmation.data.ignored_filters = ignoredFilters;
    // Copy entity identifiers into the data
    if (sub.address)      confirmation.data.address      = sub.address;
    if (sub.tick)         confirmation.data.tick          = sub.tick;
    if (sub.tick1)        confirmation.data.tick1         = sub.tick1;
    if (sub.tick2)        confirmation.data.tick2         = sub.tick2;
    if (sub.action_index !== undefined) confirmation.data.action_index = sub.action_index;
    if (sub.call_id !== undefined)      confirmation.data.call_id      = sub.call_id;
    // Echo request id if provided
    if (msg.id !== undefined) confirmation.id = msg.id;
    return confirmation;
}

// Starts or queues the SNAPSHOT fan-out for the entities this subscribe call
// newly added.
function requestSnapshots(server, client, result, prevKeys, msg) {
    // Handle snapshot requests. Only snapshot entities NEWLY subscribed on this
    // call: ChannelManager.subscribe returns already-active entities in
    // result.subscribed too (idempotent add), so without this filter a client could
    // re-send the same batch at the message-rate limit and re-trigger the full
    // per-entity snapshot DB fan-out every message (~50 queries/batch). A per-client
    // in-progress guard (like catch-up) bounds concurrent fan-outs to one batch.
    const fresh = result.subscribed.filter(sub =>
        !prevKeys.has(server.channelManager.channelKeyForSub(client.coin, sub)));
    if (fresh.length) {
        // A second subscribe{snapshot:true} landing mid fan-out must not be
        // dropped on the floor: ChannelManager has already registered the
        // entity, so it is excluded from every later fresh filter too and
        // only unsubscribe/resubscribe could ever recover its SNAPSHOT. Queue
        // it instead, so concurrency stays bounded to one fan-out AND every
        // accepted request is eventually answered.
        if (client.snapshotInProgress) server.queueSnapshots(client, fresh, msg.id);
        else                           server.startSnapshotFanout(client, fresh);
    }
}

// Freezes each newly live key's replay ceiling at the live detector's mark, so a replay
// for that key never reads a row the live feed also sends it. A key the client already
// held keeps its first ceiling; null means the coin was unseeded (catch_up.js resolves it).
function freezeReplayCeilings(server, client, prevKeys, replayCursor) {
    const detector = server.broadcaster && server.broadcaster.changeDetector;
    if (!detector || typeof detector.liveActionMark !== 'function') return;
    const mark = detector.liveActionMark(client.coin);
    if (!client.replayCeilings) client.replayCeilings = new Map();
    for (const key of client.replayCeilings.keys()) {
        if (!client.subscriptions.has(key)) client.replayCeilings.delete(key);
    }
    const midRow = typeof server.broadcaster.markJoinedMidRow === 'function';
    for (const key of client.subscriptions) {
        if (prevKeys.has(key)) continue;
        client.replayCeilings.set(key, mark);
        // Suppress live frames only when replay includes the in-flight row.
        if (midRow && replayCursor !== null)
            server.broadcaster.markJoinedMidRow(client.coin, client.id, key, replayCursor);
    }
}

function parsedReplayCursor(value) {
    if (typeof value === 'number' && !Number.isSafeInteger(value)) return null;
    let text = null;
    try { text = String(value); } catch (_) { return null; }
    return text !== null && /^[0-9]+$/.test(text) ? BigInt(text) : null;
}

class WebSocketSubscriptions {

    // Rows at and above firstInvalid are sent live again after a rollback. Held
    // keys must stop below them when a later catch-up resumes, or those rows are
    // delivered once live and once from replay.
    capReplayCeilings(coin, firstInvalid) {
        let cap;
        try { cap = BigInt(firstInvalid) - 1n; }
        catch (e) { return; }
        const detector = this.broadcaster && this.broadcaster.changeDetector;
        const seed = detector && typeof detector.seedActionMark === 'function'
            ? detector.seedActionMark(coin) : null;
        for (const client of this.getClients().values()) {
            if (client.coin !== coin || !(client.replayCeilings instanceof Map)) continue;
            for (const [key, frozen] of client.replayCeilings) {
                if (frozen === null) {
                    client.replayCeilings.set(key, seed === null || seed > cap ? cap : seed);
                } else if (frozen > cap) {
                    client.replayCeilings.set(key, cap);
                }
            }
        }
    }

    // The burst allowance this server enforces, which WELCOME advertises (welcome.js).
    messageBurst() {
        return messageBurst(this);
    }

    // Handle incoming client message
    onMessage(client, data) {
        client.lastActivity = Date.now();

        // Parsed before the rate check so a refusal can name the request it drops: the
        // frame is already capped at maxMessageSize, so the parse costs no more for a
        // client over its rate than for one under it. The message is still charged first.
        const limited = overRateLimit(this, client);
        let msg;
        let malformed = false;
        try {
            msg = JSON.parse(data.toString());
        } catch (e) {
            malformed = true;
        }

        if (limited) {
            // The dropped request's id rides on the refusal, so a client can tell which
            // subscribe to send again; a frame without one gets the bare refusal.
            const id = (msg && typeof msg === 'object' && !Array.isArray(msg)) ? msg.id : undefined;
            this.sendError(client, 'RATE_LIMITED', 'Too many messages (max ' + this.maxMsgPerSec + '/sec)', id);
            return;
        }

        if (malformed) {
            this.sendError(client, 'INVALID_ACTION', 'Malformed JSON');
            return;
        }

        if (!msg || typeof msg.action !== 'string') {
            // Echo the request id when the frame is an object that carries one.
            const id = (msg && typeof msg === 'object' && !Array.isArray(msg)) ? msg.id : undefined;
            this.sendError(client, 'INVALID_ACTION', 'Missing action field', id);
            return;
        }

        // Defense-in-depth: the ws surface is unauthenticated, and a synchronous
        // throw from any action handler escapes to `ws.on('message', ...)` with no
        // uncaughtException handler installed, terminating the process (a single
        // frame becomes a crash-loop DoS). Individual handlers validate
        // their input, but wrap the whole dispatch so any residual synchronous
        // throw returns an error frame and is logged, rather than killing the node.
        try {
            const handler = ACTION_HANDLERS.get(msg.action);
            if (handler) handler(this, client, msg);
            else         this.sendError(client, 'INVALID_ACTION', `Unknown action: ${msg.action}`, msg.id);
        } catch (err) {
            log.error('WS_HANDLER_THREW', { action: msg.action, err: err.message, stack: err.stack });
            this.sendError(client, 'INTERNAL_ERROR', 'Internal error handling message', msg.id);
        }
    }

    // Handle subscribe message
    handleSubscribe(client, msg) {
        const channels = msg.channels;
        const params   = msg.params || {};

        if (!Array.isArray(channels) || channels.length === 0) {
            this.sendError(client, 'INVALID_CHANNEL', 'channels must be a non-empty array', msg.id);
            return;
        }

        // Snapshot the keys the client already holds BEFORE subscribing, so a snapshot
        // request only fires for entities newly added by THIS call (see below).
        const prevKeys = new Set(client.subscriptions);

        const result = this.channelManager.subscribe(client, channels, params);
        if (!result.success) {
            const err = result.error;
            this.sendError(client, err.code, err.message, msg.id);
            return;
        }

        const keys = result.subscribed.map(sub => this.channelManager.channelKeyForSub(client.coin, sub));
        const hasCursor = params.since_action_index !== undefined && params.since_action_index !== null;
        const replayCursor = hasCursor && carriesActions(client.coin, keys)
            ? parsedReplayCursor(params.since_action_index) : null;
        // Same turn as the subscribe above, with no await between: see freezeReplayCeilings.
        freezeReplayCeilings(this, client, prevKeys, replayCursor);

        const ignoredFilters = ignoredFiltersFor(channels, params);

        // Send SUBSCRIBED confirmation for each entity subscribed
        for (const sub of result.subscribed) {
            this.send(client, subscribedFrame(sub, result.filter, ignoredFilters, msg));
        }

        this.log('subscribe', client.id, { channels: channels.join(','), count: result.subscribed.length });

        if (result.filter.snapshot) requestSnapshots(this, client, result, prevKeys, msg);

        // Handle catch-up requests
        if (params.since_action_index !== undefined && params.since_action_index !== null) {
            // The replay routes on the keys THIS subscribe resolved to, as the live feed does.
            this.handleCatchUp(client, params.since_action_index, result.filter, msg.id, keys);
        }
    }

    // Handle unsubscribe message
    handleUnsubscribe(client, msg) {
        const channels = msg.channels;
        const params   = msg.params || {};

        if (!Array.isArray(channels) || channels.length === 0) {
            this.sendError(client, 'INVALID_CHANNEL', 'channels must be a non-empty array', msg.id);
            return;
        }

        const result = this.channelManager.unsubscribe(client, channels, params);

        // A channel name the server does not know, or an entity channel whose params name
        // no entity, is refused with the same code subscribe gives it, so a client never
        // waits on an unsubscribe the server dropped. Valid entries in the same request
        // are still honoured below.
        for (const refusal of result.refused || []) {
            this.sendError(client, refusal.code, refusal.message, msg.id);
        }

        // Send an UNSUBSCRIBED confirmation for each entity targeted, so a client
        // can tell an honoured unsubscribe from a message the server dropped
        //. Shape matches SUBSCRIBED/Broadcaster's server-initiated
        // UNSUBSCRIBED: bare channel name plus entity identifiers as siblings.
        for (const target of result.unsubscribed) {
            if (target.was_subscribed && this.broadcaster &&
                typeof this.broadcaster.pruneJoinedMidRow === 'function') {
                const key = this.channelManager.channelKeyForSub(client.coin, target);
                this.broadcaster.pruneJoinedMidRow(client.coin, client.id, key);
            }
            const confirmation = {
                type:      'UNSUBSCRIBED',
                timestamp: Date.now(),
                data: {
                    channel:       target.channel,
                    was_subscribed: target.was_subscribed,
                    reason:        'client_request'
                }
            };
            if (target.address)      confirmation.data.address      = target.address;
            if (target.tick)         confirmation.data.tick          = target.tick;
            if (target.tick1)        confirmation.data.tick1         = target.tick1;
            if (target.tick2)        confirmation.data.tick2         = target.tick2;
            if (target.action_index !== undefined) confirmation.data.action_index = target.action_index;
            if (target.call_id !== undefined)      confirmation.data.call_id      = target.call_id;
            if (msg.id !== undefined) confirmation.id = msg.id;
            this.send(client, confirmation);
        }
    }

    // Handle list_subscriptions message
    handleListSubscriptions(client, msg) {
        const subs = this.channelManager.listSubscriptions(client);
        const response = {
            type:      'SUBSCRIPTION_LIST',
            timestamp: Date.now(),
            data: {
                count:         subs.length,
                limit:         this.channelManager.maxSubscriptions,
                subscriptions: subs
            }
        };
        if (msg.id !== undefined) response.id = msg.id;
        this.send(client, response);
    }
}

module.exports = WebSocketSubscriptions.prototype;
