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
import { NETWORK_COINS } from '../../api/networks.js';

function numberValue(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
}

function count(stats, ...path) {
    let value = stats;
    for (const key of path) value = value?.[key];
    return numberValue(value);
}

function selectedNetworkCoins(networkCoins, coins) {
    const requested = Array.isArray(coins) ? coins : networkCoins;
    return requested.filter((coin, index) => (
        networkCoins.includes(coin) && requested.indexOf(coin) === index
    ));
}

function sumMonths(coins, readsByCoin) {
    const totals = new Map();

    for (const coin of coins) {
        const series = readsByCoin.get(coin)?.data?.series?.months;
        if (!Array.isArray(series)) continue;
        for (const month of series) {
            if (typeof month?.month !== 'string') continue;
            const current = totals.get(month.month) || { month: month.month, stakes: 0, unstakes: 0 };
            current.stakes += numberValue(month.stakes);
            current.unstakes += numberValue(month.unstakes);
            totals.set(month.month, current);
        }
    }

    const months = [...totals.values()].sort((left, right) => left.month.localeCompare(right.month));
    const firstActive = months.findIndex(({ stakes, unstakes }) => stakes !== 0 || unstakes !== 0);
    return firstActive < 0 ? [] : months.slice(firstActive);
}

async function readLatestSafely(readLatest, kind, coin) {
    try {
        return { kind, coin, ok: true, body: await readLatest(kind, coin) };
    } catch (error) {
        return { kind, coin, ok: false, error };
    }
}

function newest(reads, kind) {
    let latest = null;

    for (const read of reads) {
        if (!read.ok || read.kind !== kind) continue;
        const row = Array.isArray(read.body?.data) ? read.body.data[0] : null;
        if (!row) continue;
        const candidate = {
            read,
            row,
            timestamp: numberValue(row.timestamp),
            blockIndex: numberValue(row.block_index),
        };
        if (!latest
            || candidate.timestamp > latest.timestamp
            || (candidate.timestamp === latest.timestamp && candidate.blockIndex > latest.blockIndex)) {
            latest = candidate;
        }
    }

    return latest;
}

function stakeResult(latest) {
    if (!latest) return null;
    const { coin } = latest.read;
    const { row } = latest;
    return {
        coin,
        source: row.source,
        status: row.status,
        amount: row.amount,
        block_index: numberValue(row.block_index),
        timestamp: numberValue(row.timestamp),
    };
}

function unstakeResult(latest, readsByCoin) {
    if (!latest) return null;
    const { coin } = latest.read;
    const { row } = latest;
    return {
        coin,
        source: row.source,
        status: row.status,
        amount: row.amount,
        block_index: numberValue(row.block_index),
        timestamp: numberValue(row.timestamp),
        cooldown_end_block: numberValue(row.cooldown_end_block),
        tip: numberValue(readsByCoin.get(coin)?.data?.tip),
    };
}

export async function loadStakeStats({ network, coins, readStats, readLatest } = {}) {
    const networkCoins = NETWORK_COINS[network] || [];
    const selectedCoins = selectedNetworkCoins(networkCoins, coins);
    const reads = await fanout(networkCoins, readStats);
    const readsByCoin = new Map(reads.map((read) => [read.coin, read]));
    const failed = reads.filter(({ ok }) => !ok).map(({ coin }) => coin);
    const byChain = Object.fromEntries(networkCoins.map((coin) => {
        const read = readsByCoin.get(coin);
        return [coin, read?.ok ? count(read.data, 'stake_rows', 'rows') : null];
    }));
    const successfulCoins = selectedCoins.filter((coin) => readsByCoin.get(coin)?.ok);

    if (successfulCoins.length === 0) {
        return {
            coins: selectedCoins,
            failed,
            byChain,
            stakeRows: null,
            validRows: null,
            deactivatedRows: null,
            stakers: null,
            stakerCoins: [],
            unstakes: null,
            months: [],
            latestStake: null,
            latestUnstake: null,
        };
    }

    const totals = successfulCoins.reduce((result, coin) => {
        const stats = readsByCoin.get(coin).data;
        result.stakeRows += count(stats, 'stake_rows', 'rows');
        result.validRows += count(stats, 'valid', 'rows');
        result.deactivatedRows += count(stats, 'valid', 'deactivated_rows');
        result.stakers += count(stats, 'valid', 'stakers');
        result.unstakes.rows += count(stats, 'unstakes', 'rows');
        result.unstakes.completed += count(stats, 'unstakes', 'completed_rows');
        result.unstakes.cooling += count(stats, 'unstakes', 'cooling_rows');
        result.unstakes.invalid += count(stats, 'unstakes', 'invalid_rows');
        result.unstakes.other += count(stats, 'unstakes', 'other_rows');
        return result;
    }, {
        stakeRows: 0,
        validRows: 0,
        deactivatedRows: 0,
        stakers: 0,
        unstakes: { rows: 0, completed: 0, cooling: 0, invalid: 0, other: 0 },
    });
    const stakerCoins = successfulCoins.filter((coin) => (
        count(readsByCoin.get(coin).data, 'valid', 'rows') > 0
    ));
    const stakeRequests = successfulCoins.filter((coin) => (
        count(readsByCoin.get(coin).data, 'stake_rows', 'rows') > 0
    )).map((coin) => ['stakes', coin]);
    const unstakeRequests = successfulCoins.filter((coin) => (
        count(readsByCoin.get(coin).data, 'unstakes', 'rows') > 0
    )).map((coin) => ['unstakes', coin]);
    const latestReads = await Promise.all([...stakeRequests, ...unstakeRequests].map(([kind, coin]) => (
        readLatestSafely(readLatest, kind, coin)
    )));

    return {
        coins: selectedCoins,
        failed,
        byChain,
        stakeRows: totals.stakeRows,
        validRows: totals.validRows,
        deactivatedRows: totals.deactivatedRows,
        stakers: totals.stakers,
        stakerCoins,
        unstakes: totals.unstakes,
        months: sumMonths(successfulCoins, readsByCoin),
        latestStake: stakeResult(newest(latestReads, 'stakes')),
        latestUnstake: unstakeResult(newest(latestReads, 'unstakes'), readsByCoin),
    };
}
