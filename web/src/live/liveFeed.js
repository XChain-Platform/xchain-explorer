// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import endpoints from '../api/endpoints.json';

const GLOBAL_CHANNELS = new Set(['mempool', 'blocks']);
const ADDRESS_TYPES = new Set([
    'MEMPOOL_ACTION',
    'MEMPOOL_REMOVED',
    'NEW_ACTION',
    'NEW_BLOCK',
    'TX_CONFIRMED',
    'TX_INDEXED',
]);
const MEMPOOL_TYPES = new Set([
    'MEMPOOL_ACTION',
    'MEMPOOL_REMOVED',
    'TX_CONFIRMED',
    'TX_INDEXED',
    'NEW_BLOCK',
]);
const BLOCK_TYPES = new Set(['NEW_BLOCK']);
const CONTROL_TYPES = new Set(['WELCOME', 'SUBSCRIBED', 'UNSUBSCRIBED', 'SUBSCRIPTION_LIST']);

function addressId(address) {
    const text = String(address);
    const bech32 = /^[a-z0-9]+1[ac-hj-np-z02-9]{6,}$/i.test(text);
    const uniformCase = text === text.toLowerCase() || text === text.toUpperCase();
    return bech32 && uniformCase ? text.toLowerCase() : text;
}

function normalizedSubscription(coin, channel, entityId) {
    if (typeof coin !== 'string' || coin.length === 0) {
        throw new RangeError('coin must be a non-empty string');
    }
    const normalizedCoin = coin.toUpperCase();
    if (!GLOBAL_CHANNELS.has(channel) && channel !== 'address') {
        throw new RangeError(`Unsupported live channel: ${channel}`);
    }
    if (channel === 'address' && (typeof entityId !== 'string' || entityId.length === 0)) {
        throw new RangeError('address channel requires a non-empty entityId');
    }
    if (GLOBAL_CHANNELS.has(channel) && entityId !== null && entityId !== undefined) {
        throw new RangeError(`${channel} is a global channel`);
    }
    const normalizedEntity = channel === 'address' ? addressId(entityId) : null;
    return {
        coin: normalizedCoin,
        channel,
        entityId: normalizedEntity,
        key: `${channel}:${normalizedEntity ?? ''}`,
    };
}

function requestFrame(action, entry) {
    const frame = { action, channels: [entry.channel] };
    if (entry.channel === 'address') frame.params = { address: entry.entityId };
    return frame;
}

function frameMatches(entry, frame) {
    if (!frame || CONTROL_TYPES.has(frame.type) || frame.type === 'error') return false;
    if (entry.channel === 'blocks') return BLOCK_TYPES.has(frame.type);
    if (entry.channel === 'mempool') return MEMPOOL_TYPES.has(frame.type);
    if (!ADDRESS_TYPES.has(frame.type)) return false;
    if (frame.type === 'NEW_BLOCK') return true;

    const data = frame.data ?? {};
    return data.source === entry.entityId
        || data.address === entry.entityId
        || (Array.isArray(data.destinations) && data.destinations.includes(entry.entityId));
}

function socketUrl(location, coin) {
    const scheme = location.protocol === 'http:' ? 'ws:' : 'wss:';
    const path = endpoints.exceptions.websocket.replace('{COIN}', encodeURIComponent(coin));
    return `${scheme}//${location.host}${path}`;
}

export function createLiveFeed({
    WebSocketCtor = globalThis.WebSocket,
    location = globalThis.location,
    setTimer = globalThis.setTimeout,
    clearTimer = globalThis.clearTimeout,
    random = Math.random,
    backoffBaseMs = 1_000,
    backoffCapMs = 30_000,
} = {}) {
    const connections = new Map();
    const stateListeners = new Set();
    let stateSnapshot = Object.freeze({});

    function setConnectionState(coin, state) {
        if (stateSnapshot[coin] === state) return;
        stateSnapshot = Object.freeze({ ...stateSnapshot, [coin]: state });
        for (const listener of [...stateListeners]) listener();
    }

    const connectionState = Object.freeze({
        subscribe(listener) {
            stateListeners.add(listener);
            return () => stateListeners.delete(listener);
        },
        getSnapshot() {
            return stateSnapshot;
        },
        getServerSnapshot() {
            return stateSnapshot;
        },
        forCoin(coin) {
            return stateSnapshot[String(coin).toUpperCase()] ?? 'disconnected';
        },
    });

    function send(connection, frame) {
        if (connection.socket?.readyState !== 1) return;
        connection.socket.send(JSON.stringify(frame));
    }

    function resubscribe(connection) {
        for (const entry of connection.entries.values()) {
            send(connection, requestFrame('subscribe', entry));
        }
    }

    function scheduleReconnect(connection, minimumDelayMs = 0) {
        if (connection.retired || connection.entries.size === 0 || connection.reconnectTimer !== null) return;
        const exponential = backoffBaseMs * (2 ** connection.reconnectAttempt);
        const jittered = exponential * (0.75 + random() * 0.5);
        const delay = Math.max(minimumDelayMs, Math.min(backoffCapMs, Math.max(0, jittered)));
        connection.reconnectAttempt += 1;
        setConnectionState(connection.coin, 'reconnecting');
        connection.reconnectTimer = setTimer(() => {
            connection.reconnectTimer = null;
            openConnection(connection);
        }, delay);
    }

    function reportHandlerError(error) {
        if (typeof globalThis.reportError === 'function') globalThis.reportError(error);
    }

    function dispatch(connection, frame) {
        for (const entry of connection.entries.values()) {
            if (!frameMatches(entry, frame)) continue;
            for (const handler of entry.handlers.values()) {
                try {
                    handler(frame);
                } catch (error) {
                    reportHandlerError(error);
                }
            }
        }
    }

    function handleMessage(connection, socket, event) {
        if (connection.socket !== socket) return;
        let frame;
        try {
            frame = JSON.parse(event.data);
        } catch {
            return;
        }
        if (frame.type === 'WELCOME') {
            connection.reconnectAttempt = 0;
            connection.welcomed = true;
            setConnectionState(connection.coin, 'connected');
            resubscribe(connection);
            return;
        }
        dispatch(connection, frame);
    }

    function openConnection(connection) {
        if (connection.retired || connection.entries.size === 0) return;
        setConnectionState(connection.coin, connection.reconnectAttempt > 0 ? 'reconnecting' : 'connecting');
        let socket;
        try {
            socket = new WebSocketCtor(socketUrl(location, connection.coin));
        } catch {
            scheduleReconnect(connection, 30_000);
            return;
        }
        connection.socket = socket;
        connection.welcomed = false;
        socket.addEventListener('message', (event) => handleMessage(connection, socket, event));
        socket.addEventListener('close', () => {
            if (connection.socket !== socket) return;
            const handshakeFailed = !connection.welcomed;
            connection.socket = null;
            connection.welcomed = false;
            scheduleReconnect(connection, handshakeFailed ? 30_000 : 0);
        });
        socket.addEventListener('error', () => {
            if (connection.socket === socket && socket.readyState === 1) socket.close();
        });
    }

    function retireConnection(connection) {
        connection.retired = true;
        if (connection.reconnectTimer !== null) {
            clearTimer(connection.reconnectTimer);
            connection.reconnectTimer = null;
        }
        const socket = connection.socket;
        connection.socket = null;
        if (socket && (socket.readyState === 0 || socket.readyState === 1)) socket.close();
        connections.delete(connection.coin);
        setConnectionState(connection.coin, 'disconnected');
    }

    function subscribe(coin, channel, entityId, handler) {
        if (typeof handler !== 'function') throw new TypeError('handler must be a function');
        const sub = normalizedSubscription(coin, channel, entityId);
        let connection = connections.get(sub.coin);
        if (!connection) {
            connection = {
                coin: sub.coin,
                entries: new Map(),
                reconnectAttempt: 0,
                reconnectTimer: null,
                retired: false,
                socket: null,
                welcomed: false,
            };
            connections.set(sub.coin, connection);
        }

        let entry = connection.entries.get(sub.key);
        const isNewEntry = !entry;
        if (!entry) {
            entry = { ...sub, handlers: new Map() };
            connection.entries.set(sub.key, entry);
        }
        const token = Symbol(sub.key);
        entry.handlers.set(token, handler);

        if (!connection.socket && connection.reconnectTimer === null) openConnection(connection);
        else if (isNewEntry && connection.welcomed) send(connection, requestFrame('subscribe', entry));

        let active = true;
        return () => {
            if (!active) return;
            active = false;
            const current = connection.entries.get(sub.key);
            if (!current) return;
            current.handlers.delete(token);
            if (current.handlers.size > 0) return;
            connection.entries.delete(sub.key);
            if (connection.welcomed) send(connection, requestFrame('unsubscribe', current));
            if (connection.entries.size === 0) retireConnection(connection);
        };
    }

    return Object.freeze({ subscribe, connectionState });
}

const liveFeed = createLiveFeed();

export const subscribe = liveFeed.subscribe;
export const connectionState = liveFeed.connectionState;

export default liveFeed;
