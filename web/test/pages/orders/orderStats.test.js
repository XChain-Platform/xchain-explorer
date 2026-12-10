// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it, vi } from 'vitest';

import {
    loadOrderStats,
    mergeOrderStats,
    reasonLabel,
    shortDay,
} from '../../../src/pages/orders/orderStats.js';
import { ORDER_STATS_NOW, orderStatsBody } from '../../fixtures/orderStats.js';

const COINS = ['TBTC', 'TDOGE', 'TLTC'];
const ORDERED_COINS = ['TBTC', 'TLTC', 'TDOGE'];
const WEEK = 604800;
const DAY = 86400;

function expectOneReadPerCoin(readOne, coins = COINS) {
    expect(readOne).toHaveBeenCalledTimes(coins.length);
    for (const coin of coins) {
        expect(readOne.mock.calls.filter(([called]) => called === coin)).toHaveLength(1);
    }
}

describe('loadOrderStats', () => {
    it.each([3, 50])('reads each testnet chain exactly once with %i orders', async (orders) => {
        const readOne = vi.fn((coin) => orderStatsBody(coin, { orders, recent: 2 }));

        const result = await loadOrderStats({ coins: COINS, readOne });

        expectOneReadPerCoin(readOne);
        expect(result.total).toBe(orders * COINS.length);
    });

    it('reads and merges one coin once', async () => {
        const readOne = vi.fn((coin) => orderStatsBody(coin, { orders: 3 }));

        const result = await loadOrderStats({ coins: ['TDOGE'], readOne });

        expectOneReadPerCoin(readOne, ['TDOGE']);
        expect(result.coins).toEqual(['TDOGE']);
        expect(result.by_chain).toEqual([{ coin: 'TDOGE', total: 3 }]);
    });

    it('never rejects and records a rejected chain', async () => {
        const readOne = vi.fn((coin) => {
            if (coin === 'TLTC') return Promise.reject(new Error('unavailable'));
            return orderStatsBody(coin, { orders: coin === 'TBTC' ? 2 : 5 });
        });

        const result = await loadOrderStats({ coins: COINS, readOne });

        expectOneReadPerCoin(readOne);
        expect(result.failed).toEqual(['TLTC']);
        expect(result.coins).toEqual(['TBTC', 'TDOGE']);
        expect(result.total).toBe(7);
    });

    it('counts a list payload as failed instead of throwing', async () => {
        const result = await loadOrderStats({
            coins: ['TBTC'],
            readOne: () => [{ id: 1 }],
            now: () => ORDER_STATS_NOW,
        });

        expect(result.coins).toEqual([]);
        expect(result.failed).toEqual(['TBTC']);
        expect(result.total).toBe(0);
    });
});

describe('mergeOrderStats', () => {
    it('sums bodies and applies Bitcoin, Litecoin, Dogecoin chain order', () => {
        const bodies = new Map([
            ['TBTC', orderStatsBody('TBTC', { orders: 11, recent: 2 })],
            ['TLTC', orderStatsBody('TLTC', { orders: 2, recent: 1 })],
            ['TDOGE', orderStatsBody('TDOGE', { orders: 31, recent: 3 })],
        ]);
        const results = COINS.map((coin) => ({ coin, ok: true, data: bodies.get(coin) }));

        const merged = mergeOrderStats(results);

        expect(merged.coins).toEqual(ORDERED_COINS);
        expect(merged.total).toBe(44);
        expect(merged.by_chain).toEqual([
            { coin: 'TBTC', total: 11 },
            { coin: 'TLTC', total: 2 },
            { coin: 'TDOGE', total: 31 },
        ]);
        expect(Object.values(merged.by_state).reduce((sum, count) => sum + count, 0)).toBe(44);
        expect(merged.matches).toEqual({
            total: 24,
            instant_settled: 6,
            coinpay_settled: 3,
            coinpay_waiting: 6,
            coinpay_expired: 3,
            other: 6,
        });
    });

    it('fills quiet weeks and emits exactly fourteen UTC days', () => {
        const body = orderStatsBody('TBTC', { orders: 3, recent: 1 });
        const merged = mergeOrderStats([{ coin: 'TBTC', ok: true, data: body }]);

        expect(merged.weekly.at(0).t).toBe(body.orders.weeks_from);
        expect(merged.weekly.at(-1).t).toBe(1795996800);
        expect(merged.weekly.every((entry, index) => (
            index === 0 || entry.t - merged.weekly[index - 1].t === WEEK
        ))).toBe(true);
        expect(merged.weekly.some((entry) => entry.counts.TBTC === 0)).toBe(true);
        expect(merged.daily).toHaveLength(14);
        expect(merged.daily[0].t).toBe(1795392000);
        expect(merged.daily.at(-1).t).toBe(1796515200);
        expect(merged.daily.every((entry, index) => (
            index === 0 || entry.t - merged.daily[index - 1].t === DAY
        ))).toBe(true);
    });

    it('formats short labels and the last order date in UTC', () => {
        const body = orderStatsBody('TBTC', { orders: 1 });
        body.orders.last_time = 1792384380;

        const merged = mergeOrderStats([{ coin: 'TBTC', ok: true, data: body }]);

        expect(shortDay(1788739200)).toBe('Sep 7');
        expect(merged.weekly[0].label).toBe(shortDay(merged.weekly[0].t));
        expect(merged.daily[0].label).toBe('Nov 23');
        expect(merged.last_time).toBe(1792384380);
        expect(merged.last_date).toBe('Oct 19, 2026');
    });

    it('maps every exact refusal and preserves readable fallback text', () => {
        const cases = [
            ['invalid: GIVE_COIN (unsupported COIN network)', 'unsupported coin network'],
            ['invalid: GET_COIN (unsupported COIN network)', 'unsupported coin network'],
            ['invalid: insufficient funds (GIVE_AMOUNT)', 'insufficient funds'],
            ['invalid: insufficient funds (FEE)', 'insufficient funds for the fee'],
            ['invalid: insufficient fee (native coin output required)', 'missing native coin fee'],
            ['invalid: GIVE_TICK (unknown)', 'unknown give token'],
            ['invalid: GET_TICK (unknown)', 'unknown get token'],
            ['invalid: cannot trade a token for itself', 'same token on both sides'],
            ['invalid: cannot trade native coin for native coin', 'native coin on both sides'],
            ['invalid: EXPIRATION (format)', 'bad expiration'],
            ['invalid: GIVE_AMOUNT (format)', 'bad give amount'],
            ['invalid: SOURCE (sleeping)', 'source address is sleeping'],
            ['invalid: TICK (sleeping)', 'token is sleeping'],
            ['invalid: SOURCE (not authorized)', 'source not authorized'],
        ];

        for (const [status, label] of cases) expect(reasonLabel(status)).toBe(label);
        expect(reasonLabel('invalid: custom explanation')).toBe('custom explanation');
        expect(reasonLabel('plain explanation')).toBe('plain explanation');
        expect(reasonLabel('invalid:   ')).toBe('unknown reason');
    });

    it('merges reason labels, keeps the top five, and accounts for the rest', () => {
        const left = orderStatsBody('TBTC', { orders: 8 });
        const right = orderStatsBody('TDOGE', { orders: 8 });
        left.orders.by_state.invalid = 15;
        right.orders.by_state.invalid = 10;
        left.orders.invalid_reasons = [
            { status: 'invalid: GIVE_COIN (unsupported COIN network)', count: 5 },
            { status: 'invalid: insufficient funds (GIVE_AMOUNT)', count: 4 },
            { status: 'invalid: SOURCE (sleeping)', count: 3 },
            { status: 'invalid: alpha', count: 2 },
        ];
        right.orders.invalid_reasons = [
            { status: 'invalid: GET_COIN (unsupported COIN network)', count: 2 },
            { status: 'invalid: insufficient funds (GIVE_AMOUNT)', count: 1 },
            { status: 'invalid: beta', count: 2 },
            { status: 'invalid: gamma', count: 1 },
        ];

        const merged = mergeOrderStats([
            { coin: 'TDOGE', ok: true, data: right },
            { coin: 'TBTC', ok: true, data: left },
        ]);

        expect(merged.invalid_reasons).toEqual([
            { label: 'unsupported coin network', count: 7 },
            { label: 'insufficient funds', count: 5 },
            { label: 'source address is sleeping', count: 3 },
            { label: 'alpha', count: 2 },
            { label: 'beta', count: 2 },
        ]);
        expect(merged.invalid_other).toBe(6);
    });

    it('uses successful body time extrema and lists failures in chain order', () => {
        const btc = orderStatsBody('TBTC', { orders: 2 });
        const doge = orderStatsBody('TDOGE', { orders: 2 });
        btc.now = ORDER_STATS_NOW - 100;
        btc.orders.first_time = 100;
        btc.orders.last_time = 200;
        doge.orders.first_time = 50;
        doge.orders.last_time = 300;

        const merged = mergeOrderStats([
            { coin: 'TDOGE', ok: true, data: doge },
            { coin: 'TLTC', ok: false },
            { coin: 'TBTC', ok: true, data: btc },
        ]);

        expect(merged.now).toBe(ORDER_STATS_NOW);
        expect(merged.first_time).toBe(50);
        expect(merged.last_time).toBe(300);
        expect(merged.failed).toEqual(['TLTC']);
    });

    it('returns the complete empty shape when every read fails', () => {
        const merged = mergeOrderStats(
            COINS.map((coin) => ({ coin, ok: false })),
            () => ORDER_STATS_NOW,
        );

        expect(merged.coins).toEqual([]);
        expect(merged.failed).toEqual(ORDERED_COINS);
        expect(merged.now).toBe(ORDER_STATS_NOW);
        expect(merged.total).toBe(0);
        expect(merged.by_chain).toEqual([]);
        expect(merged.by_state).toEqual({
            open: 0,
            cancelling: 0,
            expiring: 0,
            complete: 0,
            expired: 0,
            cancelled: 0,
            invalid: 0,
            unknown: 0,
        });
        expect(merged.invalid_reasons).toEqual([]);
        expect(merged.invalid_other).toBe(0);
        expect(merged.first_time).toBeNull();
        expect(merged.last_time).toBeNull();
        expect(merged.last_date).toBeNull();
        expect(merged.weeks_from).toBe(1795996800);
        expect(merged.weekly).toEqual([{
            t: 1795996800,
            label: 'Nov 30',
            counts: {},
        }]);
        expect(merged.daily).toHaveLength(14);
        expect(merged.daily.every(({ counts }) => Object.keys(counts).length === 0)).toBe(true);
        expect(merged.matches).toEqual({
            total: 0,
            instant_settled: 0,
            coinpay_settled: 0,
            coinpay_waiting: 0,
            coinpay_expired: 0,
            other: 0,
        });
    });
});
