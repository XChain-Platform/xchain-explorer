// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { amt } from '../../parts/format.js';

const DAY_SECONDS = 86400;
const SECTION_FAMILIES = Object.freeze({
    dispensers: ['dispenser'],
    dispenses: ['dispense_week'],
    runway: ['dispenser'],
    leaderboard: ['dispenser', 'dispense_week'],
    records: ['dispenser', 'dispense_week'],
});
const WEEK_SECONDS = DAY_SECONDS * 7;
const colorToken = (name) => `var(--xc-${name})`;
const STATUS_KEYS = Object.freeze([
    'open',
    'cancelling',
    'empty',
    'max_dispenses_reached',
    'expired',
    'cancelled',
    'invalid',
    'unknown',
]);

export const STATUS_GROUPS = Object.freeze([
    Object.freeze({
        key: 'open',
        label: 'Open',
        statuses: Object.freeze(['open']),
        color: 'var(--xc-success)',
        tone: 'success',
    }),
    Object.freeze({
        key: 'closing',
        label: 'Closing',
        statuses: Object.freeze(['cancelling']),
        color: colorToken('accent-primary'),
        tone: 'warning',
    }),
    Object.freeze({
        key: 'empty',
        label: 'Empty',
        statuses: Object.freeze(['empty', 'max_dispenses_reached']),
        color: colorToken('info'),
        tone: null,
    }),
    Object.freeze({
        key: 'expired',
        label: 'Expired',
        statuses: Object.freeze(['expired']),
        color: 'var(--xc-warning-text)',
        tone: 'warning',
    }),
    Object.freeze({
        key: 'cancelled',
        label: 'Cancelled',
        statuses: Object.freeze(['cancelled']),
        color: 'var(--xc-text-muted)',
        tone: null,
    }),
    Object.freeze({
        key: 'invalid',
        label: 'Invalid',
        statuses: Object.freeze(['invalid']),
        color: 'var(--xc-danger-fg)',
        tone: 'danger',
    }),
    Object.freeze({
        key: 'other',
        label: 'Other',
        statuses: Object.freeze(['unknown']),
        color: 'var(--xc-border-strong)',
        tone: null,
    }),
]);

export const WINDOWS = Object.freeze([
    Object.freeze({ key: '24h', label: '24 h' }),
    Object.freeze({ key: '7d', label: '7 days' }),
    Object.freeze({ key: 'all', label: 'All time' }),
]);

export function sectionReady(summary, section) {
    const counting = summary?.counting ?? [];
    return summary?.[section] != null
        && !counting.includes(section)
        && !(SECTION_FAMILIES[section] ?? []).some((family) => counting.includes(family));
}

function numberOf(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
}

function nullableTime(values, pick) {
    const times = values.filter((value) => value != null).map(numberOf);
    return times.length ? pick(...times) : null;
}

function decimalParts(value) {
    const text = String(value ?? '0');
    if (!/^\d+(?:\.\d*)?$/.test(text)) return { integer: 0n, scale: 0 };
    const [whole, fraction = ''] = text.split('.');
    return {
        integer: BigInt(`${whole}${fraction}`),
        scale: fraction.length,
    };
}

function compareDecimal(left, right) {
    const leftParts = decimalParts(left);
    const rightParts = decimalParts(right);
    const scale = Math.max(leftParts.scale, rightParts.scale);
    const leftInteger = leftParts.integer * (10n ** BigInt(scale - leftParts.scale));
    const rightInteger = rightParts.integer * (10n ** BigInt(scale - rightParts.scale));
    if (leftInteger === rightInteger) return 0;
    return leftInteger < rightInteger ? -1 : 1;
}

function ratioAtEightPlaces(row) {
    const remaining = decimalParts(row?.escrow_remaining);
    const escrow = decimalParts(row?.give_escrow);
    if (escrow.integer === 0n) return null;
    const numerator = remaining.integer * (10n ** BigInt(escrow.scale)) * 100000000n;
    const denominator = escrow.integer * (10n ** BigInt(remaining.scale));
    return numerator / denominator;
}

function compareRatio(left, right) {
    const leftRatio = ratioAtEightPlaces(left);
    const rightRatio = ratioAtEightPlaces(right);
    if (leftRatio === null && rightRatio === null) return 0;
    if (leftRatio === null) return 1;
    if (rightRatio === null) return -1;
    if (leftRatio !== rightRatio) return leftRatio < rightRatio ? -1 : 1;
    return compareDecimal(left.escrow_remaining, right.escrow_remaining);
}

function compareDescending(left, right, key) {
    return numberOf(right?.[key]) - numberOf(left?.[key]);
}

function stampRows(entries, readRows) {
    return entries.flatMap(({ coin, summary }) => (
        readRows(summary).map((row) => ({ ...row, coin }))
    ));
}

function ranked(entries, readRows, compare) {
    return stampRows(entries, readRows).sort(compare).slice(0, 5);
}

function sumBuckets(entries, readRows, valueKeys) {
    const buckets = new Map();
    for (const { summary } of entries) {
        for (const bucket of readRows(summary)) {
            const t = numberOf(bucket.t);
            const merged = buckets.get(t) || Object.fromEntries([
                ['t', t],
                ...valueKeys.map((key) => [key, 0]),
            ]);
            for (const key of valueKeys) merged[key] += numberOf(bucket[key]);
            buckets.set(t, merged);
        }
    }
    return [...buckets.values()].sort((left, right) => left.t - right.t);
}

function stampedRecord(entry, key) {
    const row = entry.summary?.records?.[key];
    return row ? { ...row, coin: entry.coin } : null;
}

function bestRecord(entries, key, compare) {
    return entries
        .map((entry) => stampedRecord(entry, key))
        .filter(Boolean)
        .sort(compare)[0] || null;
}

function coinPreference(coin) {
    const base = String(coin || '').replace(/^T(?=BTC|LTC|DOGE$)/, '');
    const order = ['BTC', 'LTC', 'DOGE'].indexOf(base);
    return order === -1 ? Number.MAX_SAFE_INTEGER : order;
}

function cheapestLot(entries) {
    if (!entries.length) return null;
    const selected = [...entries].sort((left, right) => (
        numberOf(right.summary?.dispensers?.total) - numberOf(left.summary?.dispensers?.total)
        || coinPreference(left.coin) - coinPreference(right.coin)
    ))[0];
    return stampedRecord(selected, 'cheapest_lot');
}

export function statusGroups(byStatus = {}) {
    return STATUS_GROUPS.map((group) => ({
        ...group,
        count: group.statuses.reduce((total, status) => (
            total + numberOf(byStatus?.[status])
        ), 0),
    }));
}

export function statusGroupOf(status) {
    return STATUS_GROUPS.find((group) => group.statuses.includes(status))
        || STATUS_GROUPS[STATUS_GROUPS.length - 1];
}

export function mergeSummaries(entries = []) {
    const loaded = (entries ?? []).filter(({ summary }) => summary);
    const ready = (section) => loaded.every(({ summary }) => summary[section] != null);
    const counting = [...new Set(loaded.flatMap(({ summary }) => summary.counting || []))];
    const dispensersReady = ready('dispensers');
    const dispensesReady = ready('dispenses');
    const runwayReady = ready('runway');
    const leaderboardReady = ready('leaderboard');
    const recordsReady = ready('records');
    const byStatus = Object.fromEntries(STATUS_KEYS.map((status) => [
        status,
        loaded.reduce((total, { summary }) => (
            total + numberOf(summary.dispensers?.by_status?.[status])
        ), 0),
    ]));
    const sum = (read) => loaded.reduce((total, { summary }) => total + numberOf(read(summary)), 0);
    const trending = Object.fromEntries(WINDOWS.map(({ key }) => {
        const validKey = key === '24h' ? 'valid_24h' : key === '7d' ? 'valid_7d' : 'valid';
        return [key, ranked(
            loaded,
            (summary) => summary.leaderboard?.trending?.[key] || [],
            (left, right) => (
                compareDescending(left, right, validKey)
                || compareDescending(left, right, 'tries')
                || compareDescending(left, right, 'last_dispense_time')
            ),
        )];
    }));
    const newest = Object.fromEntries(WINDOWS.map(({ key }) => [key, ranked(
        loaded,
        (summary) => summary.leaderboard?.new?.[key] || [],
        (left, right) => compareDescending(left, right, 'created_time'),
    )]));
    const lastTimes = loaded.map(({ summary }) => summary.dispenses?.last_time);
    const weeksFrom = loaded.map(({ summary }) => summary.dispenses?.weeks_from);

    return {
        coin: loaded.length === 1 ? loaded[0].coin : null,
        now: nullableTime(loaded.map(({ summary }) => summary.now), Math.max),
        dispensers: dispensersReady ? {
            total: sum((summary) => summary.dispensers?.total),
            new_24h: sum((summary) => summary.dispensers?.new_24h),
            new_7d: sum((summary) => summary.dispensers?.new_7d),
            by_status: byStatus,
        } : null,
        dispenses: dispensesReady ? {
            total: sum((summary) => summary.dispenses?.total),
            valid: sum((summary) => summary.dispenses?.valid),
            failed: sum((summary) => summary.dispenses?.failed),
            total_24h: sum((summary) => summary.dispenses?.total_24h),
            valid_24h: sum((summary) => summary.dispenses?.valid_24h),
            total_7d: sum((summary) => summary.dispenses?.total_7d),
            valid_7d: sum((summary) => summary.dispenses?.valid_7d),
            last_time: nullableTime(lastTimes, Math.max),
            weeks_from: nullableTime(weeksFrom, Math.min),
            weekly: sumBuckets(
                loaded,
                (summary) => summary.dispenses?.weekly || [],
                ['valid', 'failed'],
            ),
        } : null,
        runway: runwayReady ? {
            within_7d: sum((summary) => summary.runway?.within_7d),
            next_30d: sum((summary) => summary.runway?.next_30d),
            days: sumBuckets(loaded, (summary) => summary.runway?.days || [], ['count']),
        } : null,
        leaderboard: leaderboardReady ? {
            trending,
            new: newest,
            expiring_soon: ranked(
                loaded,
                (summary) => summary.leaderboard?.expiring_soon || [],
                (left, right) => numberOf(left.expiration) - numberOf(right.expiration),
            ),
            nearly_sold_out: ranked(
                loaded,
                (summary) => summary.leaderboard?.nearly_sold_out || [],
                compareRatio,
            ),
        } : null,
        records: recordsReady ? {
            biggest_stock: bestRecord(
                loaded,
                'biggest_stock',
                (left, right) => compareDecimal(right.give_escrow, left.give_escrow),
            ),
            cheapest_lot: cheapestLot(loaded),
            most_attempted: bestRecord(
                loaded,
                'most_attempted',
                (left, right) => (
                    compareDescending(left, right, 'tries')
                    || compareDescending(left, right, 'valid')
                ),
            ),
            top_buyer: bestRecord(
                loaded,
                'top_buyer',
                (left, right) => compareDescending(left, right, 'valid_dispenses'),
            ),
        } : null,
        counting,
    };
}

export function defaultWindow(lists = {}) {
    return lists?.['7d']?.length ? '7d' : 'all';
}

function utcWeek(timestamp) {
    const day = Math.floor(numberOf(timestamp) / DAY_SECONDS) * DAY_SECONDS;
    const weekday = new Date(day * 1000).getUTCDay();
    return day - (((weekday + 6) % 7) * DAY_SECONDS);
}

export function weeklyBuckets(dispenses = {}, now) {
    const weekly = Array.isArray(dispenses?.weekly) ? dispenses.weekly : [];
    const starts = [dispenses?.weeks_from, ...weekly.map(({ t }) => t)]
        .filter((value) => value != null)
        .map(utcWeek);
    if (!starts.length || now == null) return [];

    const end = utcWeek(now);
    const first = Math.min(...starts);
    const start = Math.max(first, end - (103 * WEEK_SECONDS));
    if (start > end) return [];
    const values = new Map(weekly.map((bucket) => [utcWeek(bucket.t), bucket]));
    const result = [];
    for (let t = start; t <= end; t += WEEK_SECONDS) {
        const bucket = values.get(t);
        result.push({
            t,
            valid: numberOf(bucket?.valid),
            failed: numberOf(bucket?.failed),
        });
    }
    return result;
}

export function runwayDays(runway = {}, now) {
    if (now == null) return { days: [], busiest: null };
    const start = Math.floor(numberOf(now) / DAY_SECONDS) * DAY_SECONDS;
    const values = new Map((runway?.days || []).map((day) => [numberOf(day.t), day]));
    const days = Array.from({ length: 30 }, (_, index) => {
        const t = start + (index * DAY_SECONDS);
        return { t, count: numberOf(values.get(t)?.count) };
    });
    const busiest = days.reduce((best, day) => (
        day.count > 0 && (!best || day.count > best.count) ? day : best
    ), null);
    return { days, busiest };
}

export function lotText(row = {}) {
    const lot = row?.give_ownership
        ? `Ownership of ${row?.give_tick}`
        : `${amt(row?.give_amount)} ${row?.give_tick || row?.give_coin}`;
    const price = row?.fiat
        ? `${amt(row?.fiat_amount)} ${row?.fiat}`
        : `${amt(row?.get_amount)} ${row?.get_tick || row?.get_coin}`;
    return `${lot} for ${price}`;
}

export function stockText(row = {}) {
    if (row?.give_ownership) return 'Ownership';
    return `${amt(row?.escrow_remaining ?? 0)} of ${amt(row?.give_escrow)}`;
}

export function shareLeft(row = {}) {
    const remaining = decimalParts(row?.escrow_remaining);
    const escrow = decimalParts(row?.give_escrow);
    if (escrow.integer === 0n) return '0%';
    const numerator = remaining.integer * (10n ** BigInt(escrow.scale)) * 100n;
    const denominator = escrow.integer * (10n ** BigInt(remaining.scale));
    return `${(numerator + (denominator / 2n)) / denominator}%`;
}

export function shortDay(t) {
    return new Date(numberOf(t) * 1000).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
    });
}
