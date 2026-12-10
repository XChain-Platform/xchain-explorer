// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { baseOf, CHAIN_LABELS } from '../../api/networks.js';

export const ACTIVITY_CHAIN_COLORS = Object.freeze({
    BTC: '#E07F0A',
    LTC: '#6E93D6',
    DOGE: '#AE9223',
});

const DAY_SECONDS = 24 * 60 * 60;
const DAY_LABEL = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
});
const OMITTED_RECORDS = new Set(['tokens', 'full_node_verifications']);

function number(value) {
    const result = Number(value);
    return Number.isFinite(result) ? result : 0;
}

function chainDetails(coin) {
    const base = baseOf(coin);
    return { label: CHAIN_LABELS[base], color: ACTIVITY_CHAIN_COLORS[base] };
}

function answered(read, section) {
    return read?.[section] != null;
}

function recordLabel(key) {
    if (key === 'anchor_actions') return 'Anchors';
    const words = key.replaceAll('_', ' ');
    return words.charAt(0).toUpperCase() + words.slice(1);
}

function fulfilled(result) {
    return result.status === 'fulfilled' ? result.value : null;
}

function hasSection(reads, section) {
    return reads.length > 0 && reads.every((read) => read.stats[section] != null);
}

export async function loadActionsLanding({ client, coins }) {
    const reads = await Promise.all(coins.map(async (coin) => {
        const [network, actions, stats] = await Promise.allSettled([
            client.readNetwork(coin),
            client.read('actions', { COIN: coin }, { query: { limit: 1 } }),
            client.read('activityStats', { COIN: coin }),
        ]);
        return {
            coin,
            network: fulfilled(network),
            actions: fulfilled(actions),
            stats: fulfilled(stats),
        };
    }));

    return mergeActionsLanding(coins, reads);
}

export function mergeActionsLanding(coins, reads) {
    const readsByCoin = new Map(reads.map((read) => [read.coin, read]));
    const ordered = coins.map((coin) => readsByCoin.get(coin) ?? {
        coin,
        network: null,
        actions: null,
        stats: null,
    });
    const series = coins.map((coin) => {
        const { label, color } = chainDetails(coin);
        return { key: coin, label, color };
    });
    const unavailable = ordered
        .filter((read) => !answered(read, 'network')
            || !answered(read, 'actions')
            || !answered(read, 'stats'))
        .map(({ coin }) => coin);

    const actionReads = ordered.filter((read) => answered(read, 'actions'));
    const total = actionReads.length ? {
        value: actionReads.every((read) => read.actions.total != null)
            ? actionReads.reduce((sum, read) => sum + number(read.actions.total), 0)
            : null,
        parts: actionReads.map((read) => {
            const { label, color } = chainDetails(read.coin);
            return {
                coin: read.coin,
                label,
                color,
                value: read.actions.total == null ? null : number(read.actions.total),
            };
        }),
    } : null;

    const latestRows = actionReads.flatMap((read) => {
        const row = read.actions.data?.[0];
        return row ? [{ coin: read.coin, row }] : [];
    });
    latestRows.sort((left, right) => number(right.row.timestamp) - number(left.row.timestamp)
        || number(right.row.block_index) - number(left.row.block_index));
    const newest = latestRows[0];
    const latest = newest ? {
        coin: newest.coin,
        label: chainDetails(newest.coin).label,
        action: newest.row.action,
        timestamp: number(newest.row.timestamp),
        block: number(newest.row.block_index),
    } : null;

    const statsReads = ordered.filter((read) => answered(read, 'stats'));
    const counting = [...new Set(statsReads.flatMap((read) => (
        Array.isArray(read.stats.counting) ? read.stats.counting : []
    )))];
    const recent = hasSection(statsReads, 'recent') ? statsReads.reduce((result, read) => ({
        h24: result.h24 + number(read.stats.recent?.h24?.actions),
        senders24: result.senders24 + number(read.stats.recent?.h24?.senders),
        d7: result.d7 + number(read.stats.recent?.d7?.actions),
        d30: result.d30 + number(read.stats.recent?.d30?.actions),
    }), { h24: 0, senders24: 0, d7: 0, d30: 0 }) : null;

    const typeCounts = new Map();
    for (const read of statsReads) {
        for (const item of read.stats.by_type ?? []) {
            if (!typeCounts.has(item.action)) typeCounts.set(item.action, new Map());
            const parts = typeCounts.get(item.action);
            parts.set(read.coin, (parts.get(read.coin) ?? 0) + number(item.count));
        }
    }
    const allMixRows = [...typeCounts].map(([action, counts]) => {
        const parts = coins.flatMap((coin) => {
            const value = counts.get(coin) ?? 0;
            if (value === 0) return [];
            const { label, color } = chainDetails(coin);
            return [{ coin, label, color, value }];
        });
        return { action, count: parts.reduce((sum, part) => sum + part.value, 0), parts };
    }).sort((left, right) => right.count - left.count || left.action.localeCompare(right.action));
    const mix = hasSection(statsReads, 'by_type') ? {
        rows: allMixRows.slice(0, 8),
        more: Math.max(0, allMixRows.length - 8),
    } : null;

    const returnedTimes = statsReads.flatMap((read) => (read.stats.days ?? [])
        .map(({ t }) => number(t))
        .filter((t) => t > 0));
    const newestDay = returnedTimes.length ? Math.max(...returnedTimes) : null;
    const days = hasSection(statsReads, 'days') ? (newestDay === null ? [] : Array.from({ length: 30 }, (_, index) => {
        const t = newestDay - ((29 - index) * DAY_SECONDS);
        const values = Object.fromEntries(coins.map((coin) => {
            const day = readsByCoin.get(coin)?.stats?.days?.find((item) => number(item.t) === t);
            return [coin, day ? number(day.count) : 0];
        }));
        return { t, label: DAY_LABEL.format(new Date(t * 1000)), values };
    })) : null;

    const networkReads = ordered.filter((read) => answered(read, 'network'));
    const pendingCounts = networkReads
        .map((read) => read.network.network?.unconfirmed)
        .filter((value) => value != null);
    const mempool = networkReads.length ? {
        pending: pendingCounts.length
            ? pendingCounts.reduce((sum, value) => sum + number(value), 0)
            : null,
        chains: networkReads.map((read) => chainDetails(read.coin).label),
    } : null;

    const recordCounts = new Map();
    for (const read of networkReads) {
        for (const [key, value] of Object.entries(read.network.totals ?? {})) {
            if (OMITTED_RECORDS.has(key)) continue;
            recordCounts.set(key, (recordCounts.get(key) ?? 0) + number(value));
        }
    }
    const records = networkReads.length ? [...recordCounts]
        .filter(([, count]) => count !== 0)
        .sort(([leftKey, leftCount], [rightKey, rightCount]) => (
            rightCount - leftCount || leftKey.localeCompare(rightKey)
        ))
        .slice(0, 12)
        .map(([key, count]) => ({ key, label: recordLabel(key), count })) : null;

    const busiest = days?.reduce((selected, day) => {
        const count = Object.values(day.values).reduce((sum, value) => sum + value, 0);
        return selected === null || count > selected.count ? { label: day.label, count } : selected;
    }, null);
    const allActions = allMixRows.reduce((sum, row) => sum + row.count, 0);
    const caption = allActions > 0 && busiest ? `${allMixRows[0].action} makes up ${Math.round(
        (allMixRows[0].count / allActions) * 100,
    )} percent of the last 30 days; the busiest day was ${busiest.label} with ${busiest.count} actions.` : null;

    return {
        coins,
        unavailable,
        counting,
        series,
        total,
        recent,
        latest,
        mempool,
        mix,
        days,
        records,
        caption,
    };
}
