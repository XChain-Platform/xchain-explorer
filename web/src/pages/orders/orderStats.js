// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { fanout } from '../../api/fanout.js';
import { baseOf } from '../../api/networks.js';

const DAY = 86400;
const WEEK = 7 * DAY;
const CHAIN_ORDER = ['BTC', 'LTC', 'DOGE'];
const STATE_KEYS = ['open', 'cancelling', 'expiring', 'complete', 'expired', 'cancelled', 'invalid', 'unknown'];
const MATCH_KEYS = ['total', 'instant_settled', 'coinpay_settled', 'coinpay_waiting', 'coinpay_expired', 'other'];

const REASON_LABELS = new Map([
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
]);

function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isStatsSection(value) {
    return value === null || isRecord(value);
}

function isStatsBody(value) {
    return isRecord(value)
        && Object.hasOwn(value, 'orders')
        && Object.hasOwn(value, 'matches')
        && isStatsSection(value.orders)
        && isStatsSection(value.matches);
}

function numberOrZero(value) {
    return Number.isFinite(value) ? value : 0;
}

function utcDay(t) {
    return Math.floor(t / DAY) * DAY;
}

function mondayStart(t) {
    const dayStart = utcDay(t);
    const dayOfWeek = new Date(dayStart * 1000).getUTCDay();
    return dayStart - (((dayOfWeek + 6) % 7) * DAY);
}

function coinOrder(left, right) {
    const leftOrder = CHAIN_ORDER.indexOf(baseOf(left));
    const rightOrder = CHAIN_ORDER.indexOf(baseOf(right));
    return (leftOrder < 0 ? CHAIN_ORDER.length : leftOrder)
        - (rightOrder < 0 ? CHAIN_ORDER.length : rightOrder);
}

function sumFields(sources, keys) {
    return Object.fromEntries(keys.map((key) => [
        key,
        sources.reduce((sum, source) => sum + numberOrZero(source?.[key]), 0),
    ]));
}

function countingKeys(body) {
    return [
        ...(Array.isArray(body?.counting) ? body.counting : []),
        ...(Array.isArray(body?.orders?.counting) ? body.orders.counting : []),
    ];
}

function isCounting(body, section, value) {
    if (value === null || value === undefined) return true;
    const counting = countingKeys(body);
    return counting.includes(section)
        || counting.includes(`orders.${section}`)
        || (section !== 'matches' && counting.includes('orders'));
}

function anyCounting(bodies, section, valueOf) {
    return bodies.some((body) => isCounting(body, section, valueOf(body)));
}

function makeSeries({ from, through, step, coins, bodies, source }) {
    const values = new Map(coins.map((coin) => [coin, new Map()]));
    for (const { coin, data } of bodies) {
        const entries = Array.isArray(data.orders?.[source]) ? data.orders[source] : [];
        for (const entry of entries) {
            if (!Number.isFinite(entry?.t)) continue;
            values.get(coin).set(
                entry.t,
                numberOrZero(values.get(coin).get(entry.t)) + numberOrZero(entry.count),
            );
        }
    }

    const series = [];
    for (let t = from; t <= through; t += step) {
        series.push({
            t,
            label: shortDay(t),
            counts: Object.fromEntries(coins.map((coin) => [coin, values.get(coin).get(t) ?? 0])),
        });
    }
    return series;
}

export function shortDay(t) {
    return new Date(t * 1000).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
    });
}

export function reasonLabel(status) {
    if (REASON_LABELS.has(status)) return REASON_LABELS.get(status);
    const fallback = String(status ?? '').replace(/^invalid:\s*/, '');
    return fallback || 'unknown reason';
}

export function mergeOrderStats(results, now = () => Math.floor(Date.now() / 1000)) {
    const reads = Array.isArray(results) ? results : [];
    const successful = reads
        .filter(({ ok, data }) => ok && isStatsBody(data))
        .sort((left, right) => coinOrder(left.coin, right.coin));
    const failed = reads
        .filter(({ ok, data }) => !ok || !isStatsBody(data))
        .map(({ coin }) => coin)
        .sort(coinOrder);
    const coins = successful.map(({ coin }) => coin);
    const bodies = successful.map(({ data }) => data);
    const counting = [...new Set(bodies.flatMap(countingKeys))];
    const mergedNow = bodies.length > 0
        ? Math.max(...bodies.map((body) => numberOrZero(body.now)))
        : now();
    const stateCounting = anyCounting(bodies, 'by_state', (body) => body.orders?.by_state);
    const matchesCounting = anyCounting(bodies, 'matches', (body) => body.matches);
    const totalCounting = anyCounting(bodies, 'total', (body) => body.orders?.total);
    const byChainCounting = anyCounting(bodies, 'by_chain', (body) => body.orders?.total);
    const weeklyCounting = anyCounting(bodies, 'weekly', (body) => body.orders?.weekly);
    const dailyCounting = anyCounting(bodies, 'daily', (body) => body.orders?.daily);
    const byState = stateCounting
        ? null
        : sumFields(bodies.map((body) => body.orders?.by_state), STATE_KEYS);
    const matches = matchesCounting ? null : sumFields(bodies.map((body) => body.matches), MATCH_KEYS);
    const total = totalCounting
        ? null
        : bodies.reduce((sum, body) => sum + numberOrZero(body.orders?.total), 0);
    const times = (key) => bodies
        .map((body) => body.orders?.[key])
        .filter((value) => Number.isFinite(value));
    const firstTimes = times('first_time');
    const lastTimes = times('last_time');
    const firstTime = firstTimes.length > 0 ? Math.min(...firstTimes) : null;
    const lastTime = lastTimes.length > 0 ? Math.max(...lastTimes) : null;
    const reasonCounts = new Map();
    for (const body of bodies) {
        const reasons = Array.isArray(body.orders?.invalid_reasons)
            ? body.orders.invalid_reasons
            : [];
        for (const reason of reasons) {
            const label = reasonLabel(reason?.status);
            reasonCounts.set(label, (reasonCounts.get(label) ?? 0) + numberOrZero(reason?.count));
        }
    }
    const invalidReasons = [...reasonCounts.entries()]
        .map(([label, count]) => ({ label, count }))
        .sort((left, right) => {
            const countOrder = right.count - left.count;
            if (countOrder !== 0) return countOrder;
            if (left.label === right.label) return 0;
            return left.label < right.label ? -1 : 1;
        })
        .slice(0, 5);
    const keptInvalid = invalidReasons.reduce((sum, reason) => sum + reason.count, 0);
    const weekStarts = bodies
        .map((body) => body.orders?.weeks_from)
        .filter((value) => Number.isFinite(value));
    const currentWeek = mondayStart(mergedNow);
    const weeksFrom = weekStarts.length > 0 ? Math.min(...weekStarts) : currentWeek;
    const today = utcDay(mergedNow);

    return {
        coins,
        now: mergedNow,
        failed,
        ...(counting.length > 0 ? { counting } : {}),
        total,
        by_chain: byChainCounting ? null : successful.map(({ coin, data }) => ({
            coin,
            total: numberOrZero(data.orders?.total),
        })),
        by_state: byState,
        invalid_reasons: stateCounting ? null : invalidReasons,
        invalid_other: stateCounting ? null : Math.max(0, byState.invalid - keptInvalid),
        first_time: firstTime,
        last_time: lastTime,
        last_date: lastTime === null ? null : new Date(lastTime * 1000).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            timeZone: 'UTC',
        }),
        weeks_from: weeksFrom,
        weekly: weeklyCounting ? null : makeSeries({
            from: weeksFrom,
            through: currentWeek,
            step: WEEK,
            coins,
            bodies: successful,
            source: 'weekly',
        }),
        daily: dailyCounting ? null : makeSeries({
            from: today - (13 * DAY),
            through: today,
            step: DAY,
            coins,
            bodies: successful,
            source: 'daily',
        }),
        matches,
    };
}

export async function loadOrderStats({
    coins,
    readOne,
    now = () => Math.floor(Date.now() / 1000),
}) {
    const results = await fanout(coins, readOne);
    return mergeOrderStats(results, now);
}
