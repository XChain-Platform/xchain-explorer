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

export const CHAIN_ORDER = ['BTC', 'LTC', 'DOGE'];

function decimalParts(value) {
    const match = String(value ?? '0').trim().match(/^([+-]?)(\d+)(?:\.(\d*))?$/);
    if (!match) return { negative: false, integer: '0', fraction: '' };

    const integer = match[2].replace(/^0+(?=\d)/, '');
    const fraction = (match[3] || '').replace(/0+$/, '');
    const negative = match[1] === '-' && (integer !== '0' || fraction !== '');
    return { negative, integer, fraction };
}

function compareMagnitude(left, right) {
    if (left.integer.length !== right.integer.length) {
        return left.integer.length < right.integer.length ? -1 : 1;
    }
    if (left.integer !== right.integer) return left.integer < right.integer ? -1 : 1;

    const length = Math.max(left.fraction.length, right.fraction.length);
    const leftFraction = left.fraction.padEnd(length, '0');
    const rightFraction = right.fraction.padEnd(length, '0');
    if (leftFraction === rightFraction) return 0;
    return leftFraction < rightFraction ? -1 : 1;
}

export function compareDecimal(leftValue, rightValue) {
    const left = decimalParts(leftValue);
    const right = decimalParts(rightValue);
    if (left.negative !== right.negative) return left.negative ? -1 : 1;

    const magnitude = compareMagnitude(left, right);
    return left.negative ? -magnitude : magnitude;
}

function chainPosition(coin) {
    const position = CHAIN_ORDER.indexOf(baseOf(coin));
    return position < 0 ? CHAIN_ORDER.length : position;
}

function orderedChains(chains) {
    return (Array.isArray(chains) ? chains : [])
        .map((chain, inputOrder) => ({ chain, inputOrder }))
        .sort((left, right) => (
            chainPosition(left.chain?.coin) - chainPosition(right.chain?.coin)
            || left.inputOrder - right.inputOrder
        ))
        .map(({ chain }) => chain);
}

function count(stats, field) {
    const value = Number(stats?.[field]);
    return Number.isFinite(value) ? value : 0;
}

const MARKET_SECTIONS = new Set([
    'markets_total',
    'priced_total',
    'active_24h_total',
    'native_volume_24h',
    'top_volume',
    'movers',
    'priced',
]);

function isCounting(stats, field) {
    if (stats?.[field] === null || stats?.[field] === undefined) return true;
    const counting = Array.isArray(stats?.counting) ? stats.counting : [];
    const family = field === 'fills_total' ? 'order' : 'market';
    return counting.includes(field)
        || (counting.includes(family)
            && (family === 'order' || MARKET_SECTIONS.has(field)));
}

function mergedCount(chains, field) {
    if (chains.some(({ stats }) => isCounting(stats, field))) return null;
    return chains.reduce((total, { stats }) => total + count(stats, field), 0);
}

function mergedRows(chains, field, merge) {
    if (chains.some(({ stats }) => isCounting(stats, field))) return null;
    return merge();
}

function absoluteDecimal(value) {
    const text = String(value ?? '0').trim();
    return text.startsWith('-') || text.startsWith('+') ? text.slice(1) : text;
}

function sortedRows(chains, field, metric, absolute = false) {
    return chains
        .flatMap((chain, chainOrder) => {
            const rows = Array.isArray(chain.stats?.[field]) ? chain.stats[field] : [];
            return rows.map((row, rowOrder) => ({
                chainOrder,
                coin: chain.coin,
                row,
                rowOrder,
            }));
        })
        .sort((left, right) => {
            const leftMetric = absolute ? absoluteDecimal(left.row[metric]) : left.row[metric];
            const rightMetric = absolute ? absoluteDecimal(right.row[metric]) : right.row[metric];
            const metricOrder = compareDecimal(rightMetric, leftMetric);
            if (metricOrder !== 0) return metricOrder;
            if (left.chainOrder !== right.chainOrder) return left.chainOrder - right.chainOrder;

            const rankOrder = compareDecimal(left.row.rank, right.row.rank);
            return rankOrder || left.rowOrder - right.rowOrder;
        })
        .slice(0, 5)
        .map(({ coin, row }) => ({ ...row, coin }));
}

function chainRows(chains, field, limit) {
    return chains.flatMap(({ coin, stats }) => (
        (Array.isArray(stats?.[field]) ? stats[field] : [])
            .slice(0, limit)
            .map((row) => ({ ...row, coin }))
    ));
}

function latestTrade(chains) {
    let latest = null;
    for (const { coin, stats } of chains) {
        const trade = stats?.last_trade;
        if (!trade) continue;
        if (!latest
            || compareDecimal(trade.block_time, latest.block_time) > 0
            || (compareDecimal(trade.block_time, latest.block_time) === 0
                && compareDecimal(trade.action_index, latest.action_index) > 0)) {
            latest = { ...trade, coin };
        }
    }
    return latest;
}

export function mergeMarketStats(chains) {
    const ordered = orderedChains(chains);
    const loaded = ordered.filter(({ stats, error }) => stats != null && !error);
    if (loaded.length === 0) return null;

    const failed = ordered.filter(({ stats, error }) => stats == null || error).map(({ coin }) => coin);
    const listed = mergedCount(loaded, 'markets_total');
    const fills = mergedCount(loaded, 'fills_total');
    const nativeVolumeCounting = loaded.some(
        ({ stats }) => isCounting(stats, 'native_volume_24h'),
    );

    return {
        coins: loaded.map(({ coin }) => coin),
        failed,
        counts: {
            listed,
            priced: mergedCount(loaded, 'priced_total'),
            active: mergedCount(loaded, 'active_24h_total'),
            fills,
        },
        byChain: {
            listed: listed === null ? null : loaded.map(({ coin, stats }) => ({
                coin,
                value: count(stats, 'markets_total'),
            })),
            fills: fills === null ? null : loaded.map(({ coin, stats }) => ({
                coin,
                value: count(stats, 'fills_total'),
            })),
            nativeVolume: nativeVolumeCounting ? null : loaded.map(({ coin, stats }) => ({
                coin,
                value: String(stats.native_volume_24h),
            })),
        },
        topVolume: mergedRows(
            loaded,
            'top_volume',
            () => sortedRows(loaded, 'top_volume', 'volume_24h'),
        ),
        movers: mergedRows(
            loaded,
            'movers',
            () => sortedRows(loaded, 'movers', 'change_24h', true),
        ),
        priced: mergedRows(
            loaded,
            'priced',
            () => chainRows(loaded, 'priced', Infinity).slice(0, 6),
        ),
        newest: mergedRows(
            loaded,
            'newest',
            () => chainRows(loaded, 'newest', loaded.length === 1 ? 5 : 2),
        ),
        lastTrade: latestTrade(loaded),
    };
}

export async function loadMarketStats({ client, coins } = {}) {
    const orderedCoins = (Array.isArray(coins) ? coins : [])
        .map((coin, inputOrder) => ({ coin, inputOrder }))
        .sort((left, right) => (
            chainPosition(left.coin) - chainPosition(right.coin)
            || left.inputOrder - right.inputOrder
        ))
        .map(({ coin }) => coin);
    const chains = await Promise.all(orderedCoins.map(async (coin) => {
        try {
            const stats = await client.read('marketStats', { COIN: coin });
            return { coin, stats, error: null };
        } catch (error) {
            return { coin, stats: null, error };
        }
    }));

    return { chains, merged: mergeMarketStats(chains) };
}
