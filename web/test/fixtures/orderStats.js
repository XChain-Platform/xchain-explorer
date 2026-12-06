// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export const ORDER_STATS_NOW = 1796558400;

const DAY = 86400;
const WEEK = 7 * DAY;
const TESTNET_COINS = ['TBTC', 'TLTC', 'TDOGE'];
const STATES = ['open', 'cancelling', 'expiring', 'complete', 'expired', 'cancelled', 'invalid', 'unknown'];
const INVALID_STATUSES = [
    'invalid: GIVE_COIN (unsupported COIN network)',
    'invalid: insufficient funds (GIVE_AMOUNT)',
];

function dayStart(t) {
    return Math.floor(t / DAY) * DAY;
}

function weekStart(t) {
    const day = dayStart(t);
    return day - (((new Date(day * 1000).getUTCDay() + 6) % 7) * DAY);
}

function sparseCounts(times, bucket) {
    const counts = new Map();
    for (const time of times) {
        const t = bucket(time);
        counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    return [...counts.entries()]
        .sort(([left], [right]) => left - right)
        .map(([t, count]) => ({ t, count }));
}

export function orderStatsBody(coin, { orders = 3, recent = 0 } = {}) {
    if (!TESTNET_COINS.includes(coin)) throw new RangeError(`Unsupported testnet coin: ${coin}`);
    if (!Number.isInteger(orders) || orders < 0) throw new RangeError('orders must be a non-negative integer');
    if (!Number.isInteger(recent) || recent < 0 || recent > orders) {
        throw new RangeError('recent must be between zero and orders');
    }

    const currentWeek = weekStart(ORDER_STATS_NOW);
    const recentTimes = Array.from({ length: recent }, (_, index) => (
        dayStart(ORDER_STATS_NOW) - (((index % 13) + 1) * DAY) + 3600
    ));
    const olderTimes = Array.from({ length: orders - recent }, (_, index) => (
        currentWeek - ((4 + ((index % 5) * 2)) * WEEK) + 43200 + (Math.floor(index / 5) * 60)
    ));
    const times = [...recentTimes, ...olderTimes].sort((left, right) => left - right);
    const byState = Object.fromEntries(STATES.map((state) => [state, 0]));
    for (let index = 0; index < orders; index += 1) byState[STATES[index % STATES.length]] += 1;
    const invalidReasons = INVALID_STATUSES
        .map((status, index) => ({
            status,
            count: Math.floor((byState.invalid + INVALID_STATUSES.length - 1 - index) / INVALID_STATUSES.length),
        }))
        .filter(({ count }) => count > 0);

    return {
        coin,
        now: ORDER_STATS_NOW,
        orders: {
            total: orders,
            first_time: times[0] ?? null,
            last_time: times.at(-1) ?? null,
            by_state: byState,
            invalid_reasons: invalidReasons,
            invalid_other: 0,
            weeks_from: times.length > 0 ? weekStart(times[0]) : currentWeek,
            weekly: sparseCounts(times, weekStart),
            days_from: dayStart(ORDER_STATS_NOW) - (13 * DAY),
            daily: sparseCounts(recentTimes, dayStart),
        },
        matches: {
            total: 8,
            instant_settled: 2,
            coinpay_settled: 1,
            coinpay_waiting: 2,
            coinpay_expired: 1,
            other: 2,
        },
    };
}
