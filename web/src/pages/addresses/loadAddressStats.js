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
import { baseOf, btcCoin } from '../../api/networks.js';

const BASE_ORDER = Object.freeze(['BTC', 'LTC', 'DOGE']);
const ACTIVE_WINDOWS = Object.freeze(['h24', 'd7', 'd30', 'd90']);
const STATS_SECTIONS = Object.freeze([
    'used_total',
    'registered_total',
    'first_action_time',
    'active',
    'newest',
]);

function orderedCoins(coin, coins) {
    const selected = coin ? [coin] : Array.isArray(coins) ? [...coins] : [];
    return selected.sort((left, right) => (
        BASE_ORDER.indexOf(baseOf(left)) - BASE_ORDER.indexOf(baseOf(right))
    ));
}

function settledRead(read) {
    return Promise.resolve().then(read).then(
        (data) => ({ ok: true, data }),
        (error) => ({ ok: false, error })
    );
}

function chainRow(read) {
    if (!read.ok) {
        return {
            coin: read.coin,
            failed: true,
            used_total: null,
            active: null,
            last_action_time: null,
        };
    }

    return {
        coin: read.coin,
        failed: false,
        used_total: read.data.used_total,
        active: read.data.active,
        last_action_time: read.data.last_action_time,
    };
}

function sumField(reads, select) {
    if (reads.length === 0) return null;
    const values = reads.map((read) => select(read.data));
    if (values.some((value) => value == null)) return null;
    return values.reduce((total, value) => total + value, 0);
}

function sectionReads(reads, section) {
    return reads.filter(({ data }) => !data.counting?.includes(section));
}

function sumSection(reads, section, select) {
    const selected = sectionReads(reads, section);
    return selected.length === reads.length ? sumField(selected, select) : null;
}

function mergedCounting(reads, complete) {
    if (!complete) return [...STATS_SECTIONS];
    return [...new Set(reads.flatMap(({ data }) => (
        Array.isArray(data.counting) ? data.counting : []
    )))];
}

function mergeNewest(reads, coinOrder) {
    const rows = reads.flatMap((read) => {
        const newest = Array.isArray(read.data.newest) ? read.data.newest : [];
        return newest.map((row, rowOrder) => ({
            coinOrder: coinOrder.get(read.coin),
            rowOrder,
            sourceRank: row.rank,
            coin: read.coin,
            address: row.address,
            first_action: row.first_action,
            first_block: row.first_block,
            first_time: row.first_time,
            actions: row.actions,
        }));
    });

    rows.sort((left, right) => {
        const leftMissing = left.first_time == null;
        const rightMissing = right.first_time == null;
        if (leftMissing !== rightMissing) return leftMissing ? 1 : -1;
        if (!leftMissing && left.first_time !== right.first_time) {
            return right.first_time - left.first_time;
        }
        if (left.coinOrder !== right.coinOrder) return left.coinOrder - right.coinOrder;
        if (left.sourceRank !== right.sourceRank) return left.sourceRank - right.sourceRank;
        return left.rowOrder - right.rowOrder;
    });

    return rows.slice(0, 6).map((row, index) => ({
        rank: index + 1,
        coin: row.coin,
        address: row.address,
        first_action: row.first_action,
        first_block: row.first_block,
        first_time: row.first_time,
        actions: row.actions,
    }));
}

function mergeHolders(holderCoin, read) {
    const status = read.ok ? 'ok' : read.error?.status === 404 ? 'missing' : 'failed';
    const sourceRows = read.ok && Array.isArray(read.data.holders) ? read.data.holders : [];
    return {
        coin: holderCoin,
        tick: 'XCHAIN',
        status,
        holder_count: read.ok ? read.data.holder_count : null,
        rows: sourceRows.slice(0, 5).map((row) => ({
            rank: row.rank,
            address: row.address,
            amount: row.amount,
            percent: row.percent,
        })),
    };
}

export async function loadAddressStats({ network, coin, coins, readStats, readHolders } = {}) {
    const coinsInView = orderedCoins(coin, coins);
    const holderCoin = coin || btcCoin(network);
    const [reads, holderRead] = await Promise.all([
        fanout(coinsInView, readStats),
        settledRead(() => readHolders(holderCoin)),
    ]);
    const answered = reads.filter(({ ok }) => ok);
    const complete = reads.length > 0 && answered.length === reads.length;
    const aggregateReads = complete ? answered : [];
    const firstActionReads = sectionReads(aggregateReads, 'first_action_time');
    const actionTimes = firstActionReads
        .map(({ data }) => data.first_action_time)
        .filter((value) => value != null);
    const coinOrder = new Map(coinsInView.map((coinCode, index) => [coinCode, index]));
    const activeReads = sectionReads(aggregateReads, 'active');
    const activeComplete = activeReads.length === aggregateReads.length
        && activeReads.every(({ data }) => data.active !== null);
    const newestReads = sectionReads(aggregateReads, 'newest');
    const newestComplete = newestReads.length === aggregateReads.length
        && newestReads.every(({ data }) => Array.isArray(data.newest));

    return {
        coins: coinsInView,
        failed: reads.filter(({ ok }) => !ok).map(({ coin: failedCoin }) => failedCoin),
        counting: mergedCounting(answered, complete),
        used_total: sumSection(aggregateReads, 'used_total', ({ used_total }) => used_total),
        registered_total: sumSection(
            aggregateReads,
            'registered_total',
            ({ registered_total }) => registered_total,
        ),
        first_action_time: firstActionReads.length === aggregateReads.length
            && actionTimes.length > 0
            ? Math.min(...actionTimes)
            : null,
        active: aggregateReads.length === 0 || !activeComplete
            ? null
            : Object.fromEntries(ACTIVE_WINDOWS.map((window) => [
                window,
                sumField(activeReads, ({ active }) => active?.[window]),
            ])),
        chains: reads.map(chainRow),
        newest: aggregateReads.length === 0
            ? null
            : newestComplete ? mergeNewest(newestReads, coinOrder) : null,
        holders: mergeHolders(holderCoin, holderRead),
    };
}
