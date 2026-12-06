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
import { baseOf, NETWORK_COINS } from '../../api/networks.js';

const CHAIN_ORDER = Object.freeze({ BTC: 0, LTC: 1, DOGE: 2 });

function orderedCoins(network) {
    return [...(NETWORK_COINS[network] || [])].sort((left, right) => (
        CHAIN_ORDER[baseOf(left)] - CHAIN_ORDER[baseOf(right)]
    ));
}

function numberOrZero(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
}

function sum(reads, valueOf) {
    return reads.reduce((total, read) => total + numberOrZero(valueOf(read.data)), 0);
}

function countingSections(reads) {
    const sections = [];
    for (const { data } of reads) {
        for (const section of Array.isArray(data?.counting) ? data.counting : []) {
            if (typeof section === 'string' && !sections.includes(section)) sections.push(section);
        }
    }
    return sections;
}

function sectionPending(reads, counting, section) {
    return counting.includes(section) || reads.some(({ data }) => data?.[section] == null);
}

function mergeStatuses(reads) {
    const counts = new Map();
    for (const read of reads) {
        const statuses = Array.isArray(read.data?.by_status) ? read.data.by_status : [];
        for (const row of statuses) {
            if (typeof row?.status !== 'string') continue;
            counts.set(row.status, (counts.get(row.status) || 0) + numberOrZero(row.count));
        }
    }

    return [...counts.entries()]
        .map(([status, count]) => ({ status, count }))
        .sort((left, right) => {
            if (left.count !== right.count) return right.count - left.count;
            if (left.status === right.status) return 0;
            return left.status < right.status ? -1 : 1;
        });
}

function mergeFeatures(reads) {
    const features = new Map();
    for (const read of reads) {
        for (const [name, value] of Object.entries(read.data?.features || {})) {
            features.set(name, (features.get(name) || 0) + numberOrZero(value));
        }
    }
    return Object.fromEntries(features);
}

function compareRanked(left, right, metric, nullLast = false) {
    const leftMetric = left.row?.[metric];
    const rightMetric = right.row?.[metric];
    if (nullLast && (leftMetric == null || rightMetric == null)) {
        if (leftMetric == null && rightMetric != null) return 1;
        if (leftMetric != null && rightMetric == null) return -1;
    }

    const metricOrder = numberOrZero(rightMetric) - numberOrZero(leftMetric);
    if (metricOrder !== 0) return metricOrder;
    if (left.coinOrder !== right.coinOrder) return left.coinOrder - right.coinOrder;
    const rankOrder = numberOrZero(left.row?.rank) - numberOrZero(right.row?.rank);
    return rankOrder || left.rowOrder - right.rowOrder;
}

function mergeRanked(reads, list, metric, nullLast = false) {
    const rows = reads.flatMap((read, coinOrder) => {
        const source = Array.isArray(read.data?.[list]) ? read.data[list] : [];
        return source.map((row, rowOrder) => ({
            coin: read.coin,
            coinOrder,
            row,
            rowOrder,
        }));
    });

    return rows
        .sort((left, right) => compareRanked(left, right, metric, nullLast))
        .slice(0, 5)
        .map(({ coin, row }, index) => {
            const { rank: _rank, ...entry } = row;
            return { rank: index + 1, coin, ...entry };
        });
}

function mergeRecentCalls(reads) {
    let top = null;
    let topCalls = -1;
    for (const read of reads) {
        const candidate = read.data?.recent_calls?.top;
        if (!candidate) continue;
        const calls = numberOrZero(candidate.calls);
        if (calls > topCalls) {
            top = { coin: read.coin, ...candidate };
            topCalls = calls;
        }
    }

    return {
        calls: sum(reads, (data) => data?.recent_calls?.calls),
        contracts: sum(reads, (data) => data?.recent_calls?.contracts),
        top,
    };
}

function mergeTemplates(reads) {
    const templates = new Map();
    let firstAppearance = 0;

    for (const read of reads) {
        const source = Array.isArray(read.data?.templates) ? read.data.templates : [];
        const ranked = source
            .map((row, rowOrder) => ({ row, rowOrder }))
            .sort((left, right) => (
                numberOrZero(left.row?.rank) - numberOrZero(right.row?.rank)
                || left.rowOrder - right.rowOrder
            ));

        for (const { row } of ranked) {
            if (typeof row?.code_hash !== 'string') continue;
            let merged = templates.get(row.code_hash);
            if (!merged) {
                merged = {
                    code_hash: row.code_hash,
                    coins: [],
                    deploys: 0,
                    name: null,
                    cooldown_blocks: null,
                    firstAppearance,
                };
                templates.set(row.code_hash, merged);
                firstAppearance += 1;
            }
            if (!merged.coins.includes(read.coin)) merged.coins.push(read.coin);
            merged.deploys += numberOrZero(row.deploys);
            if (merged.name == null && row.name != null) merged.name = row.name;
            if (merged.cooldown_blocks == null && row.cooldown_blocks != null) {
                merged.cooldown_blocks = row.cooldown_blocks;
            }
        }
    }

    return [...templates.values()]
        .sort((left, right) => (
            right.deploys - left.deploys || left.firstAppearance - right.firstAppearance
        ))
        .slice(0, 5)
        .map(({ firstAppearance: _firstAppearance, ...template }, index) => ({
            rank: index + 1,
            coins: template.coins,
            code_hash: template.code_hash,
            name: template.name,
            deploys: template.deploys,
            cooldown_blocks: template.cooldown_blocks,
        }));
}

function mergeView(reads) {
    if (reads.length === 0) return null;

    const counting = countingSections(reads);
    const pending = (section) => sectionPending(reads, counting, section);

    const newestTimes = pending('deploys') ? [] : reads
        .map(({ data }) => data?.deploys?.newest_time)
        .filter((value) => value != null)
        .map(Number)
        .filter(Number.isFinite);

    const view = {
        contracts_total: pending('contracts_total')
            ? null
            : sum(reads, (data) => data?.contracts_total),
        valid_total: pending('valid_total') ? null : sum(reads, (data) => data?.valid_total),
        by_status: pending('by_status') ? null : mergeStatuses(reads),
        deployers: pending('deployers') ? null : sum(reads, (data) => data?.deployers),
        code_hashes: pending('code_hashes') ? null : sum(reads, (data) => data?.code_hashes),
        deploys: pending('deploys') ? null : {
            d7: sum(reads, (data) => data?.deploys?.d7),
            d30: sum(reads, (data) => data?.deploys?.d30),
            newest_time: newestTimes.length === 0 ? null : Math.max(...newestTimes),
        },
        features: pending('features') ? null : mergeFeatures(reads),
        newest: pending('newest') ? null : mergeRanked(reads, 'newest', 'block_time', true),
        most_used: pending('most_used') ? null : mergeRanked(reads, 'most_used', 'calls'),
        recent_calls: pending('recent_calls') ? null : mergeRecentCalls(reads),
        templates: pending('templates') ? null : mergeTemplates(reads),
    };
    if (reads.some(({ data }) => Object.hasOwn(data || {}, 'counting'))) view.counting = counting;
    return view;
}

export async function loadContractStats({ network, coin = null, readStats } = {}) {
    const networkCoins = orderedCoins(network);
    const coins = coin == null ? networkCoins : [coin];
    const reads = await fanout(networkCoins, readStats);
    const readsByCoin = new Map(reads.map((read) => [read.coin, read]));
    const counts = Object.fromEntries(networkCoins.map((networkCoin) => {
        const read = readsByCoin.get(networkCoin);
        return [networkCoin, read?.ok ? read.data?.contracts_total ?? null : null];
    }));
    const answeredCounts = Object.values(counts).filter((count) => count != null);
    const viewReads = coins
        .map((viewCoin) => readsByCoin.get(viewCoin))
        .filter((read) => read?.ok);

    return {
        network,
        coins,
        failed: reads.filter(({ ok }) => !ok).map(({ coin: failedCoin }) => failedCoin),
        counts,
        network_total: answeredCounts.length === 0
            ? null
            : answeredCounts.reduce((total, count) => total + numberOrZero(count), 0),
        view: mergeView(viewReads),
    };
}
