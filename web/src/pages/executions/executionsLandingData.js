// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    baseOf,
    CHAIN_LABELS,
    NETWORK_COINS,
    NETWORK_LABELS,
} from '../../api/networks.js';

function cssVariable(name) {
    return `var(--xc-${name})`;
}

export const STATUS_SEGMENTS = Object.freeze([
    Object.freeze({ key: 'valid', label: 'Valid', color: 'var(--xc-success)' }),
    Object.freeze({ key: 'reverted', label: 'Reverted', color: cssVariable('warning') }),
    Object.freeze({ key: 'invalid', label: 'Invalid', color: 'var(--xc-danger-fg)' }),
    Object.freeze({ key: 'failed', label: 'Failed', color: cssVariable('danger') }),
    Object.freeze({ key: 'out_of_resource', label: 'Out of resource', color: cssVariable('info') }),
    Object.freeze({ key: 'other', label: 'Other', color: 'var(--xc-text-muted)' }),
]);

const CHAIN_ORDER = Object.freeze(['BTC', 'LTC', 'DOGE']);

function networkCoinsInDisplayOrder(network) {
    const coins = NETWORK_COINS[network] ?? [];
    return CHAIN_ORDER.flatMap((chain) => coins.filter((value) => baseOf(value) === chain));
}

function sumOf(stats, readValue) {
    return stats.reduce((sum, value) => sum + readValue(value), 0);
}

function countingSections(stats) {
    return [...new Set(stats.flatMap((body) => (
        Array.isArray(body.counting) ? body.counting : []
    )))];
}

function sectionAvailable(stats, property, counting, aliases = [property]) {
    return stats.length > 0
        && aliases.every((section) => !counting.includes(section))
        && stats.every((body) => body[property] != null);
}

function totalAvailable(stats, counting) {
    return sectionAvailable(stats, 'total', counting)
        && stats.every((body) => typeof body.total === 'number');
}

function compareMethodNames(left, right) {
    if (left < right) return -1;
    if (left > right) return 1;
    return 0;
}

function mergeRecent(scopeStats) {
    const newestTimes = scopeStats
        .map((stats) => stats.recent.newest_time)
        .filter((value) => value !== null);

    return {
        h24: sumOf(scopeStats, (stats) => stats.recent.h24),
        d30: sumOf(scopeStats, (stats) => stats.recent.d30),
        newestTime: newestTimes.length > 0 ? Math.max(...newestTimes) : null,
    };
}

function mergeStatus(scopeStats) {
    const values = new Map(STATUS_SEGMENTS.map(({ key }) => [
        key,
        sumOf(scopeStats, (stats) => stats.by_status[key] ?? 0),
    ]));
    const total = sumOf(STATUS_SEGMENTS, ({ key }) => values.get(key));
    const valid = values.get('valid');

    return {
        total,
        valid,
        rate: total === 0 ? null : Math.round((valid * 100) / total),
        segments: STATUS_SEGMENTS.map((segment) => ({
            ...segment,
            value: values.get(segment.key),
        })),
    };
}

function mergeGas(scopeReads) {
    let largest = null;
    let largestValue = null;

    for (const { coin, stats } of scopeReads) {
        const candidate = stats.gas.largest;
        if (candidate === null) continue;
        const candidateValue = BigInt(candidate.gas_used);
        if (largestValue !== null && candidateValue <= largestValue) continue;
        largestValue = candidateValue;
        largest = {
            gasUsed: candidate.gas_used,
            method: candidate.method,
            contractIndex: candidate.contract_index,
            contractName: candidate.contract_name,
            coin,
            chainLabel: CHAIN_LABELS[baseOf(coin)],
        };
    }

    return {
        total: scopeReads
            .reduce((sum, { stats }) => sum + BigInt(stats.gas.total), 0n)
            .toString(),
        largest,
        callers: sumOf(scopeReads, ({ stats }) => stats.callers),
    };
}

function mergeMethods(scopeStats) {
    const merged = new Map();

    for (const stats of scopeStats) {
        for (const method of stats.methods) {
            const current = merged.get(method.method);
            merged.set(method.method, {
                method: method.method,
                count: (current?.count ?? 0) + method.count,
                lastIndex: Math.max(current?.lastIndex ?? 0, method.last_index),
            });
        }
    }

    const rows = [...merged.values()]
        .sort((left, right) => (
            right.count - left.count
            || right.lastIndex - left.lastIndex
            || compareMethodNames(left.method, right.method)
        ))
        .slice(0, 8)
        .map(({ method, count }, index) => ({ rank: index + 1, method, count }));

    return {
        rows,
        constructorCalls: sumOf(scopeStats, (stats) => stats.constructor_calls),
    };
}

export function mergeExecutionsLanding({ network, coin, coins, reads }) {
    const readsByCoin = new Map(reads.map((read) => [read.coin, read.stats]));
    const networkCoins = networkCoinsInDisplayOrder(network);
    const answeredNetworkStats = networkCoins
        .map((networkCoin) => readsByCoin.get(networkCoin))
        .filter((stats) => stats != null);
    const networkCounting = countingSections(answeredNetworkStats);
    const chains = networkCoins.map((networkCoin) => {
        const stats = readsByCoin.get(networkCoin) ?? null;
        return {
            coin: networkCoin,
            label: CHAIN_LABELS[baseOf(networkCoin)],
            total: stats !== null
                && totalAvailable([stats], Array.isArray(stats.counting) ? stats.counting : [])
                ? stats.total
                : null,
        };
    });
    const unavailable = networkCoins.flatMap((networkCoin) => (
        readsByCoin.get(networkCoin) == null
            ? [CHAIN_LABELS[baseOf(networkCoin)]]
            : []
    ));
    const scopeCoins = coin ? [coin] : (coins ?? []);
    const scopeReads = scopeCoins
        .map((scopeCoin) => ({ coin: scopeCoin, stats: readsByCoin.get(scopeCoin) }))
        .filter(({ stats }) => stats != null);
    const scopeStats = scopeReads.map(({ stats }) => stats);
    const counting = countingSections(scopeStats);
    const hasTotal = totalAvailable(scopeStats, counting);
    const hasNetworkTotal = totalAvailable(answeredNetworkStats, networkCounting);
    const hasRecent = sectionAvailable(scopeStats, 'recent', counting);
    const hasStatus = sectionAvailable(
        scopeStats,
        'by_status',
        counting,
        ['status', 'by_status'],
    );
    const hasGas = sectionAvailable(scopeStats, 'gas', counting, ['gas', 'callers'])
        && scopeStats.every((stats) => stats.callers != null);
    const hasMethods = sectionAvailable(
        scopeStats,
        'methods',
        counting,
        ['methods', 'constructor_calls'],
    ) && scopeStats.every((stats) => stats.constructor_calls != null);

    return {
        chains,
        unavailable,
        counting,
        total: {
            value: hasTotal && hasNetworkTotal
                ? sumOf(scopeStats, (stats) => stats.total)
                : null,
            networkTotal: hasNetworkTotal
                ? sumOf(answeredNetworkStats, (stats) => stats.total)
                : null,
            networkLabel: NETWORK_LABELS[network].toLowerCase(),
        },
        recent: hasRecent ? mergeRecent(scopeStats) : null,
        status: hasStatus ? mergeStatus(scopeStats) : null,
        gas: hasGas ? mergeGas(scopeReads) : null,
        methods: hasMethods ? mergeMethods(scopeStats) : null,
    };
}

export async function loadExecutionsLanding({ client, network, coin, coins }) {
    const reads = await Promise.all((NETWORK_COINS[network] ?? []).map(async (networkCoin) => {
        try {
            const stats = await client.read('executionStats', { COIN: networkCoin });
            return { coin: networkCoin, stats };
        } catch {
            return { coin: networkCoin, stats: null };
        }
    }));

    return mergeExecutionsLanding({ network, coin, coins, reads });
}
