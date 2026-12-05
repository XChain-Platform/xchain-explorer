// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';

import {
    bucketTrades,
    depthSeries,
    rangeWindow,
} from '../../src/pages/market/marketChartData.js';

const DAY_SECONDS = 24 * 60 * 60;

describe('rangeWindow', () => {
    const now = 2_000_000_000;

    it.each([
        ['1D', 'hour', 1],
        ['1W', 'hour', 7],
        ['1M', 'day', 30],
        ['3M', 'day', 90],
        ['1Y', 'day', 365],
    ])('builds the %s window', (range, interval, days) => {
        expect(rangeWindow(range, now, 1)).toEqual({
            interval,
            from: now - days * DAY_SECONDS,
            to: now,
        });
    });

    it('uses the first trade for All when it is within the 1000-bucket cap', () => {
        const firstTrade = now - 400 * DAY_SECONDS;

        expect(rangeWindow('All', now, firstTrade)).toEqual({
            interval: 'day',
            from: firstTrade,
            to: now,
        });
    });

    it('moves the All start forward to cap the window at 1000 buckets', () => {
        const window = rangeWindow('All', now, now - 1_500 * DAY_SECONDS);
        const firstBucket = Math.floor(window.from / DAY_SECONDS);
        const lastBucket = Math.floor(window.to / DAY_SECONDS);

        expect(window).toEqual({
            interval: 'day',
            from: Math.floor(now / DAY_SECONDS) * DAY_SECONDS - 999 * DAY_SECONDS,
            to: now,
        });
        expect(lastBucket - firstBucket + 1).toBe(1_000);
    });

    it('rejects an unknown range', () => {
        expect(() => rangeWindow('2Y', now, 1)).toThrow('Unknown market chart range: 2Y');
    });
});

describe('bucketTrades', () => {
    const hour = 60 * 60;
    const start = Date.parse('2026-01-02T10:00:00.000Z') / 1000;
    const window = { interval: 'hour', from: start, to: start + 3 * hour };
    const trades = [
        { type: 'buy', price: '10', amount: '1.25', block_index: 102, timestamp: start + 20 * 60 },
        { type: 'sell', price: '9', amount: '2', block_index: 101, timestamp: start + 20 * 60 },
        { type: 'buy', price: '11', amount: '0.5', block_index: 103, timestamp: '2026-01-02T10:40:00.000Z' },
        { type: 'sell', price: '12', amount: '3', block_index: 104, timestamp: start + hour + 5 * 60 },
        { type: 'buy', price: '8', amount: '1', block_index: 105, timestamp: '2026-01-02T11:55:00.000Z' },
        { type: 'buy', price: '13', amount: '0.25', block_index: 106, timestamp: start + 2 * hour + 10 * 60 },
        { type: 'sell', price: '12.5', amount: '0.75', block_index: 107, timestamp: '2026-01-02T12:50:00.000Z' },
    ];

    it('shapes seven trades across three hours into ordered candles', () => {
        expect(bucketTrades(trades, window)).toEqual([
            { time: start, open: 9, high: 11, low: 9, close: 11, volume: 3.75 },
            { time: start + hour, open: 12, high: 12, low: 8, close: 8, volume: 4 },
            { time: start + 2 * hour, open: 13, high: 13, low: 12.5, close: 12.5, volume: 1 },
        ]);
    });

    it('drops trades outside the window while retaining its boundaries', () => {
        const outside = [
            { price: '1', amount: '1', block_index: 1, timestamp: start - 1 },
            { price: '2', amount: '2', block_index: 2, timestamp: start },
            { price: '3', amount: '3', block_index: 3, timestamp: window.to },
            { price: '4', amount: '4', block_index: 4, timestamp: window.to + 1 },
        ];

        expect(bucketTrades(outside, window)).toEqual([
            { time: start, open: 2, high: 2, low: 2, close: 2, volume: 2 },
            { time: window.to, open: 3, high: 3, low: 3, close: 3, volume: 3 },
        ]);
    });

    it('returns no candles for empty input', () => {
        expect(bucketTrades([], window)).toEqual([]);
    });
});

describe('depthSeries', () => {
    it('builds cumulative bid and ask steps from the best price outward', () => {
        expect(depthSeries({
            bids: [['10', '1.25'], ['9', '2.5']],
            asks: [['11', '0.5'], ['12', '1.5']],
        })).toEqual({
            bids: [{ price: 10, total: 1.25 }, { price: 9, total: 3.75 }],
            asks: [{ price: 11, total: 0.5 }, { price: 12, total: 2 }],
        });
    });

    it('returns empty series for empty or missing input', () => {
        expect(depthSeries({ bids: [], asks: [] })).toEqual({ bids: [], asks: [] });
        expect(depthSeries()).toEqual({ bids: [], asks: [] });
        expect(depthSeries(null)).toEqual({ bids: [], asks: [] });
    });
});
