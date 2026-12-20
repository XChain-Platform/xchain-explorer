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
 * XChain Explorer - Broadcaster, channel fan-out
 *
 * Delivery of one frame to every subscriber of a channel key: the per-client
 * types filter, the fields projection, the
 * schema-version and stale stamps, and the once auto-unsubscribe.
 *
 * HOW THIS ATTACHES
 *
 * Authored as a class body and exported as that class's prototype, so
 * broadcaster.js can copy the methods onto Broadcaster.prototype by descriptor.
 * Nothing here is ever instantiated: `this` is the Broadcaster instance at call
 * time, exactly as it was when the methods sat inline. The per-subscriber delivery
 * and once-removal steps broadcastToChannelKey was cut into are plain module
 * functions, so the Broadcaster's method surface is the same set of names it
 * always had.
 *
 ********************************************************************/

'use strict';

// BigInt-safe JSON serializer (shared with WebSocketServer via serialize.js so the
// two socket-send paths cannot drift). See serialize.js for the BigInt rationale.
const { safeStringify } = require('../serialize.js');
const { WS_SCHEMA_VERSION } = require('../schema_version.js');
const { getLogger } = require('../../observability');
const log = getLogger();

// At most one WS_BACKPRESSURE_SKIP line per client per window (a stuck client on
// a busy fan-out can hit the drop thousands of times a second).
const BACKPRESSURE_LOG_WINDOW_MS = 60000;

// Frames that describe state rather than an action: no action name, and not a
// name the types filter can be asked for. A types filter narrows action and
// lifecycle frames only, so these pass it, or a blocks, network, token or market
// subscription (and a narrowed address or dispenser one) could never be served.
const STATE_FRAME_TYPES = new Set([
    'NEW_BLOCK', 'NETWORK_STATS',
    'ADDRESS_UPDATE', 'TOKEN_UPDATE', 'MARKET_UPDATE', 'DISPENSER_UPDATE'
]);

// Channels that carry action or lifecycle frames next to their state frames.
// Only there does a state frame bypass a types filter without being a match.
const MIXED_CHANNELS = new Set(['address', 'dispenser']);

// A once subscription is spent by a match. On a mixed channel a types-narrowed
// subscription is not matched by a state frame that merely passed the filter.
function spendsOnce(filter, event, channelKey) {
    if (!filter.once) return false;
    if (!filter.types || !STATE_FRAME_TYPES.has(event.type)) return true;
    return !MIXED_CHANNELS.has(channelKey.split(':')[1]);
}

class ChannelFanout {

    // Send an event to every client subscribed to one channel. An entityId narrows the
    // key to a single entity (coin:channel:id); without one the frame goes to the
    // coin-wide channel (coin:channel) that anyone can watch.
    broadcastToChannel(coin, channel, event, actionData, entityId, eventForClient) {
        let channelKey;
        if (entityId) {
            channelKey = coin + ':' + channel + ':' + entityId;
        } else {
            channelKey = coin + ':' + channel;
        }
        this.broadcastToChannelKey(channelKey, eventForClient || event, actionData);
    }

    // Broadcast to a specific channel key with filter evaluation. `replayed` marks a
    // frame the catch-up replay rebuilds from the row, which a key that joined mid-row
    // gets from that replay instead; it is skipped before admission and the once spend.
    broadcastToChannelKey(channelKey, event, actionData, actionRow, replayed) {
        const channelManager = this.wsServer.channelManager;
        const subscribers    = channelManager.getSubscribers(channelKey);
        if (!subscribers || subscribers.size === 0) return;

        const clients  = this.wsServer.getClients();
        const toRemove = []; // once: true subscriptions to remove after send

        for (const [clientId, filter] of subscribers) {
            const client = clients.get(clientId);
            if (!client) continue;
            if (replayed && actionRow && actionRow.joined && actionRow.joined.has(clientId + '|' + channelKey)) continue;
            const clientEvent = typeof event === 'function' ? event(client, channelKey) : event;
            if (!clientEvent) continue;

            if (!deliverToSubscriber(this, client, filter, clientEvent, actionData, actionRow, channelKey)) continue;

            // Track once subscriptions for removal
            if (spendsOnce(filter, clientEvent, channelKey)) {
                toRemove.push({ clientId, channelKey });
            }
        }

        // Remove once subscriptions and send UNSUBSCRIBED
        removeOnceSubscriptions(this, channelManager, subscribers, clients, toRemove);
    }

    // Record a key that went live while a row is in flight (its replay ceiling is that
    // row), so the row's lifecycle frames reach it once, from the replay, never live too.
    markJoinedMidRow(coin, clientId, channelKey, replayCursor) {
        const row = this._actionRows && this._actionRows.get(coin);
        if (!row || !row.joined) return;
        let rowIndex;
        try { rowIndex = BigInt(row.action.action_index); } catch (_) { return; }
        if (replayCursor < rowIndex) row.joined.add(clientId + '|' + channelKey);
    }

    pruneJoinedMidRow(coin, clientId, channelKey) {
        const row = this._actionRows && this._actionRows.get(coin);
        if (row && row.joined) row.joined.delete(clientId + '|' + channelKey);
    }

    // Spend one client's once subscription on a channel key after a frame was delivered
    // outside the fan-out (the catch-up replay), with the same UNSUBSCRIBED frame.
    spendOnceSubscription(clientId, channelKey) {
        const channelManager = this.wsServer.channelManager;
        removeOnceSubscriptions(this, channelManager, channelManager.getSubscribers(channelKey),
            this.wsServer.getClients(), [{ clientId, channelKey }]);
    }

    // Evaluate filter pipeline against an event
    passesFilter(filter, event, actionData) {
        // Types filter: check event type or action field. State frames are not
        // action families and always pass.
        if (filter.types && !STATE_FRAME_TYPES.has(event.type)) {
            const actionType = (actionData && actionData.action) || (event.data && event.data.action) || event.type;
            if (!filter.types.has(actionType) && !filter.types.has(event.type)) {
                return false;
            }
        }

        return true;
    }

    // Apply fields projection: keep only requested keys in data, preserve envelope
    applyFieldsProjection(event, fields) {
        const projected = {
            type:      event.type,
            chain:     event.chain,
            network:   event.network,
            timestamp: event.timestamp,
            data:      {}
        };
        if (event.id !== undefined) projected.id = event.id;
        if (event.catch_up)         projected.catch_up = true;
        // Keep the stale-tip marker, so a filtered replay frame never reads as live.
        if (event.stale)            projected.stale = true;

        // Copy own keys only, so a requested name like `constructor` never pulls in an inherited member.
        for (const key of fields) {
            if (Object.hasOwn(event.data, key) && event.data[key] !== undefined) {
                projected.data[key] = event.data[key];
            }
        }
        return projected;
    }

    // Extract the address fields a lifecycle payload names (no producer sets a singular
    // `destination`). `destinations` names the parties of a system action, which has no source.
    extractAddresses(data) {
        const addrs = new Set();
        if (data.source)        addrs.add(data.source);
        if (data.payer_address) addrs.add(data.payer_address);
        if (data.payee_address) addrs.add(data.payee_address);
        if (data.address)       addrs.add(data.address);
        if (Array.isArray(data.destinations)) {
            for (const party of data.destinations) if (party) addrs.add(party);
        }
        return addrs;
    }

    shedBackedUpClient(client) {
        shedBackedUpClient(this, client);
    }
}

// Counts a frame dropped for a backed-up subscriber, sheds the connection once, and
// reports the skip throttled per client so the drop leaves a trace without flooding the log.
function noteBackpressureSkip(broadcaster, client, deferClose) {
    client.backpressureSkips = (client.backpressureSkips || 0) + 1;
    if (deferClose) client.backpressureClosePending = true;
    else shedBackedUpClient(broadcaster, client);
    const now = Date.now();
    if (now - (client.backpressureLoggedAt || 0) < BACKPRESSURE_LOG_WINDOW_MS) return;
    client.backpressureLoggedAt = now;
    log.warn('WS_BACKPRESSURE_SKIP', {
        client:   client.id,
        coin:     client.coin,
        buffered: client.ws.bufferedAmount,
        max:      broadcaster.maxBackpressure,
        skips:    client.backpressureSkips
    });
}

// Close a client that just lost a frame with code 4008, once. Nothing after the
// dropped frame reaches it, so its cursor stays before the gap and its reconnect
// catch-up replays the frame; ws's own close timeout destroys a socket that never drains.
function shedBackedUpClient(broadcaster, client) {
    if (client.backpressureClosing) return;
    client.backpressureClosing = true;
    log.warn('WS_BACKPRESSURE_CLOSE', {
        client:   client.id,
        coin:     client.coin,
        buffered: client.ws.bufferedAmount,
        max:      broadcaster.maxBackpressure
    });
    try {
        client.ws.close(4008, 'backpressure');
    } catch (e) {
        // Non-fatal: a socket that cannot close is already gone
    }
}

// The filter step for one subscriber: the filter pipeline, backpressure, the
// projection, then the stamped send. Answers false when the subscriber was
// filtered out, skipped, or its send threw, which is what keeps a once subscription
// that was never delivered from being removed; true otherwise, including a socket
// that is not open (no send, but the once subscription still counts as spent).
function deliverToSubscriber(broadcaster, client, filter, event, actionData, actionRow, channelKey) {
    // Filter pipeline (AND logic): all non-null filters must pass
    if (!broadcaster.passesFilter(filter, event, actionData)) return false;

    if (actionRow) {
        const admitted = actionRow.admissions.get(client.id);
        if (admitted === false) return false;
        if (admitted === undefined) {
            const canStartRow = client.ws.bufferedAmount <= broadcaster.maxBackpressure;
            actionRow.admissions.set(client.id, canStartRow);
            if (!canStartRow) {
                noteBackpressureSkip(broadcaster, client, client.backpressureClosePending === true);
                return false;
            }
        }
    } else if (client.ws.bufferedAmount > broadcaster.maxBackpressure) {
        // A non-row frame can be dropped while an admitted action row is still
        // producing frames. The action_row_start/action_row_end boundary defers
        // the close so the row remains indivisible.
        const rowInFlight = broadcaster._actionRows && broadcaster._actionRows.has(client.coin);
        noteBackpressureSkip(broadcaster, client, rowInFlight);
        return false;
    }

    // Apply fields projection
    const msg = filter.fields ? broadcaster.applyFieldsProjection(event, filter.fields) : event;

    // Send (stamped with the envelope schema version AFTER projection,
    // so the marker survives a fields filter; see ws/schema_version.js)
    if (client.ws.readyState === 1) {
        try {
            if (msg && typeof msg === 'object' && msg.schema_version === undefined)
                msg.schema_version = WS_SCHEMA_VERSION;
            // Same additive stale marker send stamps, and for the same
            // reason: a live frame from a coin whose indexed tip is behind
            // must not read as the chain tip. After projection too, so a
            // fields filter cannot strip it.
            if (msg && typeof msg === 'object' && msg.stale === undefined &&
                broadcaster.changeDetector && broadcaster.changeDetector.staleCoins &&
                broadcaster.changeDetector.staleCoins.has(client.coin))
                msg.stale = true;
            client.ws.send(safeStringify(msg));
            // Snapshot reads arm only their active entity key. A successful live
            // send during that window forces the snapshot to re-read before send.
            if (client.snapshotLiveSeq instanceof Map && client.snapshotLiveSeq.has(channelKey))
                client.snapshotLiveSeq.set(channelKey, client.snapshotLiveSeq.get(channelKey) + 1);
        } catch (e) {
            // Connection error
            return false;
        }
    }
    return true;
}

// The once step after the fan-out: drop each spent once subscription from the
// channel and the client, and tell the client with an UNSUBSCRIBED frame.
function removeOnceSubscriptions(broadcaster, channelManager, subscribers, clients, toRemove) {
    for (const { clientId, channelKey: key } of toRemove) {
        const client = clients.get(clientId);
        broadcaster.pruneJoinedMidRow(client && client.coin, clientId, key);
        subscribers.delete(clientId);
        if (subscribers.size === 0) channelManager.subscriptions.delete(key);
        if (client) {
            client.subscriptions.delete(key);
            // Emit the bare channel name with the entity id as a sibling field,
            // matching SUBSCRIBED/SUBSCRIPTION_LIST, instead of the internal
            // coin-prefixed channel key (e.g. "BTC:address:1abc...") -- a client
            // that tracks subscriptions by the bare name could never match this
            // frame and would leak the bookkeeping entry as still-live.
            const parsed = channelManager.parseChannelKey(key);
            broadcaster.send(client, {
                type:      'UNSUBSCRIBED',
                timestamp: Date.now(),
                data:      Object.assign({ channel: parsed.channel }, parsed.entityKey, { reason: 'once' })
            });
        }
    }
}

module.exports = ChannelFanout.prototype;
