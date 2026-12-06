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
import { int } from '../../parts/format.js';

const CHAIN_ORDER = Object.freeze(['BTC', 'LTC', 'DOGE']);

function orderOf(coin) {
    const order = CHAIN_ORDER.indexOf(baseOf(coin));
    return order < 0 ? CHAIN_ORDER.length : order;
}

function numberOrNull(value) {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

function statusRead(coins, readStatus) {
    return fanout([coins[0]], readStatus).then(([result]) => (
        result.ok ? result.data : null
    ));
}

export async function loadBlocksLanding({ coins, readBlocks, readStats, readStatus }) {
    const [blockReads, statsReads, status] = await Promise.all([
        fanout(coins, readBlocks),
        fanout(coins, readStats),
        statusRead(coins, readStatus),
    ]);
    const blocksByCoin = new Map(blockReads.map((result) => [result.coin, result]));
    const statsByCoin = new Map(statsReads.map((result) => [result.coin, result]));

    const chains = coins.map((coin) => {
        const blocks = blocksByCoin.get(coin);
        const stats = statsByCoin.get(coin);
        const rows = blocks?.ok && Array.isArray(blocks.data?.data) ? blocks.data.data : [];
        const statsBody = stats?.ok && stats.data && typeof stats.data === 'object'
            ? stats.data
            : null;
        const first = rows[0];

        return {
            coin,
            tip: first ? {
                block: first.block_index ?? null,
                time: first.timestamp ?? null,
            } : null,
            total: blocks?.ok ? numberOrNull(blocks.data?.total) : null,
            latest: latestBlocks(rows),
            avgSeconds: statsBody?.avg_block_seconds ?? null,
            counting: Array.isArray(statsBody?.counting) ? statsBody.counting : [],
            sync: syncOf(status, coin),
            blocksFailed: !blocks?.ok,
            statsFailed: !stats?.ok,
        };
    }).sort((left, right) => orderOf(left.coin) - orderOf(right.coin));

    const totals = chains.map(({ total }) => total).filter((total) => total !== null);
    return {
        chains,
        total: totals.length ? totals.reduce((sum, total) => sum + total, 0) : null,
    };
}

export function latestBlocks(rows) {
    if (!Array.isArray(rows)) return [];
    return rows.slice(0, 6).map((row, index) => {
        const next = rows[index + 1];
        const gap = Number.isFinite(row?.timestamp) && Number.isFinite(next?.timestamp)
            ? row.timestamp - next.timestamp
            : null;
        const actions = row?.actions && typeof row.actions === 'object'
            ? Object.values(row.actions).reduce((sum, count) => (
                typeof count === 'number' && Number.isFinite(count) && count > 0
                    ? sum + count
                    : sum
            ), 0)
            : 0;

        return {
            block: row?.block_index ?? null,
            time: row?.timestamp ?? null,
            gap,
            actions,
        };
    });
}

export function actionsLabel(n) {
    if (n === 0) return 'empty';
    if (n === 1) return '1 action';
    return `${int(n)} actions`;
}

function oneDecimal(value) {
    return value.toFixed(1).replace(/\.0$/, '');
}

export function formatSeconds(s) {
    if (s < 90) return `${Math.round(s)} s`;
    if (s < 5400) return `${oneDecimal(s / 60)} min`;
    return `${oneDecimal(s / 3600)} h`;
}

export function formatGap(s) {
    if (s === null || !Number.isFinite(s)) return int(null);
    if (s < 0) return `minus ${formatSeconds(-s)}`;
    return `+${formatSeconds(s)}`;
}

export function formatAverage(s) {
    if (s === 'Still counting') return s;
    if (s === null || !Number.isFinite(s) || s <= 0) return int(null);
    return formatSeconds(s);
}

export function syncOf(status, coin) {
    if (!status || typeof status !== 'object') {
        return { kind: 'unknown', short: int(null), pill: 'Status unknown', tone: null };
    }
    const hasState = status.indexer_state
        && Object.hasOwn(status.indexer_state, coin);
    const hasDecoderLag = status.decoder_lag_blocks
        && Object.hasOwn(status.decoder_lag_blocks, coin);
    if (!hasState && !hasDecoderLag) {
        return { kind: 'unknown', short: int(null), pill: 'Status unknown', tone: null };
    }
    if (status.replica_halted?.[coin] === true) {
        return { kind: 'paused', short: 'paused', pill: 'Indexing paused', tone: 'warning' };
    }

    const state = status.indexer_state?.[coin];
    const chainLag = numberOrNull(status.chain_lag_blocks?.[coin]) ?? 0;
    const decoderLag = state === 'future_block_wait'
        ? 0
        : (numberOrNull(status.decoder_lag_blocks?.[coin]) ?? 0);
    const behind = chainLag + decoderLag;
    if (behind === 0) {
        return {
            kind: 'sync',
            short: 'in sync',
            pill: 'In sync, waiting for next block',
            tone: 'success',
        };
    }

    return {
        kind: 'behind',
        short: `${int(behind)} behind`,
        pill: behind === 1
            ? 'Catching up, 1 block behind'
            : `Catching up, ${int(behind)} blocks behind`,
        tone: 'warning',
    };
}
