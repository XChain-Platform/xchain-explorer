// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createLiveFeed } from '../../src/live/liveFeed.js';

class FakeWebSocket {
    static instances = [];

    constructor(url) {
        this.url = url;
        this.readyState = 0;
        this.sent = [];
        this.listeners = new Map();
        FakeWebSocket.instances.push(this);
    }

    addEventListener(type, listener) {
        const listeners = this.listeners.get(type) ?? [];
        listeners.push(listener);
        this.listeners.set(type, listeners);
    }

    emit(type, event = {}) {
        for (const listener of this.listeners.get(type) ?? []) listener(event);
    }

    open() {
        this.readyState = 1;
        this.emit('open');
    }

    message(frame) {
        this.emit('message', { data: JSON.stringify(frame) });
    }

    send(frame) {
        this.sent.push(JSON.parse(frame));
    }

    close() {
        if (this.readyState === 3) return;
        this.readyState = 3;
        this.emit('close');
    }

    disconnect() {
        this.close();
    }
}

function createFeed(protocol = 'https:') {
    return createLiveFeed({
        WebSocketCtor: FakeWebSocket,
        location: { protocol, host: 'explorer.example' },
        random: () => 0.5,
    });
}

function welcome(socket) {
    socket.open();
    socket.message({ type: 'WELCOME', data: {} });
}

beforeEach(() => {
    FakeWebSocket.instances = [];
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('live feed connections', () => {
    it('connects to the same-origin coin path and subscribes after WELCOME', () => {
        const feed = createFeed();
        feed.subscribe('tbtc', 'address', 'BC1QTEST234', vi.fn());

        expect(FakeWebSocket.instances).toHaveLength(1);
        const socket = FakeWebSocket.instances[0];
        expect(socket.url).toBe('wss://explorer.example/TBTC/api/websocket');
        expect(socket.sent).toEqual([]);

        welcome(socket);
        expect(socket.sent).toEqual([{
            action: 'subscribe',
            channels: ['address'],
            params: { address: 'bc1qtest234' },
        }]);
        expect(feed.connectionState.forCoin('TBTC')).toBe('connected');
    });

    it('uses ws on an HTTP origin', () => {
        const feed = createFeed('http:');
        feed.subscribe('TBTC', 'blocks', null, vi.fn());

        expect(FakeWebSocket.instances[0].url).toBe('ws://explorer.example/TBTC/api/websocket');
    });

    it('shares a server subscription until the last local handler leaves', () => {
        const feed = createFeed();
        const firstOff = feed.subscribe('TBTC', 'mempool', null, vi.fn());
        const secondOff = feed.subscribe('TBTC', 'mempool', null, vi.fn());
        const socket = FakeWebSocket.instances[0];
        welcome(socket);

        expect(socket.sent).toEqual([{ action: 'subscribe', channels: ['mempool'] }]);
        firstOff();
        expect(socket.sent).toHaveLength(1);
        secondOff();
        expect(socket.sent[1]).toEqual({ action: 'unsubscribe', channels: ['mempool'] });
        expect(socket.readyState).toBe(3);
        expect(feed.connectionState.forCoin('TBTC')).toBe('disconnected');
    });

    it('dispatches only frames belonging to the subscribed channel and entity', () => {
        const feed = createFeed();
        const mempool = vi.fn();
        const address = vi.fn();
        feed.subscribe('TBTC', 'mempool', null, mempool);
        feed.subscribe('TBTC', 'address', '1watched', address);
        const socket = FakeWebSocket.instances[0];
        welcome(socket);

        socket.message({ type: 'NEW_BLOCK', data: { block_index: '10' } });
        socket.message({ type: 'MEMPOOL_ACTION', data: { tx_hash: 'a', source: '1other' } });
        socket.message({
            type: 'TX_CONFIRMED',
            data: { tx_hash: 'a', source: '1other', destinations: ['1watched'] },
        });

        expect(mempool.mock.calls.map(([frame]) => frame.type)).toEqual([
            'NEW_BLOCK',
            'MEMPOOL_ACTION',
            'TX_CONFIRMED',
        ]);
        expect(address.mock.calls.map(([frame]) => frame.type)).toEqual([
            'NEW_BLOCK',
            'TX_CONFIRMED',
        ]);
    });

    it('reconnects with backoff and restores every unique subscription', () => {
        const feed = createFeed();
        feed.subscribe('TBTC', 'mempool', null, vi.fn());
        feed.subscribe('TBTC', 'address', '1watched', vi.fn());
        const first = FakeWebSocket.instances[0];
        welcome(first);
        first.disconnect();

        expect(feed.connectionState.forCoin('TBTC')).toBe('reconnecting');
        expect(FakeWebSocket.instances).toHaveLength(1);
        vi.advanceTimersByTime(999);
        expect(FakeWebSocket.instances).toHaveLength(1);
        vi.advanceTimersByTime(1);
        expect(FakeWebSocket.instances).toHaveLength(2);

        const second = FakeWebSocket.instances[1];
        welcome(second);
        expect(second.sent).toEqual([
            { action: 'subscribe', channels: ['mempool'] },
            {
                action: 'subscribe',
                channels: ['address'],
                params: { address: '1watched' },
            },
        ]);
        expect(feed.connectionState.forCoin('TBTC')).toBe('connected');
    });

    it('waits 30 seconds before retrying a failed handshake', () => {
        const feed = createFeed();
        feed.subscribe('TBTC', 'mempool', null, vi.fn());
        FakeWebSocket.instances[0].disconnect();

        vi.advanceTimersByTime(29_999);
        expect(FakeWebSocket.instances).toHaveLength(1);
        vi.advanceTimersByTime(1);
        expect(FakeWebSocket.instances).toHaveLength(2);
    });

    it('publishes immutable connection-state snapshots', () => {
        const feed = createFeed();
        const listener = vi.fn();
        const stop = feed.connectionState.subscribe(listener);
        const off = feed.subscribe('TBTC', 'blocks', null, vi.fn());
        const connecting = feed.connectionState.getSnapshot();
        welcome(FakeWebSocket.instances[0]);
        const connected = feed.connectionState.getSnapshot();
        off();
        stop();

        expect(connecting).toEqual({ TBTC: 'connecting' });
        expect(connected).toEqual({ TBTC: 'connected' });
        expect(connecting).not.toBe(connected);
        expect(listener).toHaveBeenCalledTimes(3);
    });
});
