// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { baseOf } from '../../api/networks.js';

export const CHAIN_ORDER = Object.freeze(['BTC', 'LTC', 'DOGE']);

const SWAP_STATES = Object.freeze([
    'open',
    'cancelling',
    'expiring',
    'complete',
    'cancelled',
    'expired',
    'invalid',
    'unknown',
]);
const COUNTING_SECTIONS = Object.freeze(['swaps', 'matches', 'top_pairs']);

function numberOrZero(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
}

function sectionCounting(stats, section) {
    return stats?.[section] == null
        || (Array.isArray(stats.counting) && stats.counting.includes(section));
}

function missingEndpointStats(error) {
    if (!(error instanceof RangeError) || !error.message.startsWith('Unknown endpoint:')) {
        return null;
    }
    return {
        swaps: null,
        next_expiry: null,
        matches: null,
        top_pairs: null,
        counting: [...COUNTING_SECTIONS],
    };
}

function chainOrder(coin) {
    const order = CHAIN_ORDER.indexOf(baseOf(coin));
    return order < 0 ? CHAIN_ORDER.length : order;
}

function orderedChains(chains) {
    return (Array.isArray(chains) ? chains : [])
        .map((chain, index) => ({ chain, index }))
        .sort((left, right) => (
            chainOrder(left.chain.coin) - chainOrder(right.chain.coin)
            || left.index - right.index
        ))
        .map(({ chain }) => chain);
}

function pickTimedEntry(loaded, field, timeField, latest) {
    let selected = null;
    for (const { coin, stats } of loaded) {
        const entry = stats?.[field];
        if (!entry) continue;
        if (!selected) {
            selected = { coin, entry };
            continue;
        }
        const difference = numberOrZero(entry[timeField]) - numberOrZero(selected.entry[timeField]);
        if ((latest && difference > 0) || (!latest && difference < 0)) {
            selected = { coin, entry };
        }
    }
    return selected ? { coin: selected.coin, ...selected.entry } : null;
}

function mergeTopPairs(loaded) {
    const pairs = loaded.flatMap(({ coin, stats }) => (
        (Array.isArray(stats?.top_pairs) ? stats.top_pairs : []).map((pair, rowOrder) => ({
            coin,
            coinOrder: chainOrder(coin),
            pair,
            rowOrder,
        }))
    ));

    return pairs
        .sort((left, right) => (
            numberOrZero(right.pair.swaps) - numberOrZero(left.pair.swaps)
            || numberOrZero(right.pair.last_time) - numberOrZero(left.pair.last_time)
            || left.coinOrder - right.coinOrder
            || numberOrZero(left.pair.rank) - numberOrZero(right.pair.rank)
            || left.rowOrder - right.rowOrder
        ))
        .slice(0, 5)
        .map(({ coin, pair }, index) => {
            const { rank: ignoredRank, ...rest } = pair;
            return { rank: index + 1, coin, ...rest };
        });
}

export function mergeSwapStats(chains) {
    const ordered = orderedChains(chains);
    const loaded = ordered.filter(({ stats }) => stats != null);
    if (loaded.length === 0) return null;

    const counting = COUNTING_SECTIONS.filter((section) => (
        loaded.some(({ stats }) => sectionCounting(stats, section))
    ));
    const swapsCounting = counting.includes('swaps');
    const matchesCounting = counting.includes('matches');
    const pairsCounting = counting.includes('top_pairs');

    const counts = Object.fromEntries(loaded.map(({ coin, stats }) => (
        [coin, sectionCounting(stats, 'swaps') ? null : numberOrZero(stats.swaps.total)]
    )));
    const byState = swapsCounting ? null : Object.fromEntries(SWAP_STATES.map((state) => [
        state,
        loaded.reduce((sum, { stats }) => sum + numberOrZero(stats?.swaps?.by_state?.[state]), 0),
    ]));

    const merged = {
        coins: ordered.map(({ coin }) => coin),
        failed: ordered.filter(({ stats }) => stats == null).map(({ coin }) => coin),
        counts,
        total: swapsCounting
            ? null
            : loaded.reduce((sum, { stats }) => sum + numberOrZero(stats.swaps.total), 0),
        live: swapsCounting
            ? null
            : loaded.reduce((sum, { stats }) => sum + numberOrZero(stats.swaps.live), 0),
        by_state: byState,
        next_expiry: swapsCounting
            ? null
            : pickTimedEntry(loaded, 'next_expiry', 'expiration', false),
        matches_total: matchesCounting
            ? null
            : loaded.reduce((sum, { stats }) => sum + numberOrZero(stats.matches.total), 0),
        latest_match: matchesCounting ? null : pickTimedEntry(
            loaded.map(({ coin, stats }) => ({ coin, stats: { latest: stats?.matches?.latest } })),
            'latest',
            'block_time',
            true,
        ),
        top_pairs: pairsCounting ? null : mergeTopPairs(loaded),
    };
    if (counting.length > 0) merged.counting = counting;
    return merged;
}

export async function loadSwapsLanding({ client, coins } = {}) {
    const reads = await Promise.all((Array.isArray(coins) ? coins : []).map(async (coin) => {
        try {
            const stats = await client.read('swapStats', { COIN: coin });
            return { coin, stats, error: null };
        } catch (error) {
            return { coin, stats: missingEndpointStats(error), error };
        }
    }));
    const chains = orderedChains(reads);
    return { chains, merged: mergeSwapStats(chains) };
}
