// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const TESTNET_COINS = Object.freeze(['TBTC', 'TDOGE', 'TLTC']);

function tokenRow(coin, coinIndex, kind, rank) {
    const blockIndex = 164400 - (coinIndex * 100) - rank;
    const blockTime = 1764900000 - (coinIndex * 1000) - (rank * 60);
    const supply = `900719925474${String(1000 + (coinIndex * 100) + rank)}`;
    return {
        rank,
        tick: `${coin}.${kind}.${rank}`,
        supply,
        max_supply: supply,
        decimals: 0,
        block_index: blockIndex,
        block_time: blockTime,
    };
}

function rowsFor(coin, coinIndex, kind, rows, extra) {
    return Array.from({ length: rows }, (_, index) => {
        const rank = index + 1;
        return { ...tokenRow(coin, coinIndex, kind, rank), ...extra(rank) };
    });
}

export function tokenStatsBody(coin, rows) {
    const coinIndex = TESTNET_COINS.indexOf(coin);
    if (coinIndex < 0) throw new RangeError(`Unsupported testnet coin: ${coin}`);
    if (!Number.isInteger(rows) || rows < 0) throw new RangeError('rows must be a non-negative integer');

    return {
        coin,
        tip: { block: 164400 - (coinIndex * 100), time: 1764900000 - (coinIndex * 1000) },
        window: {
            days: 7,
            from_time: 1764295200 - (coinIndex * 1000),
            to_time: 1764900000 - (coinIndex * 1000),
        },
        tokens_total: 33 + (coinIndex * 13),
        top_by_holders: rowsFor(coin, coinIndex, 'held', rows, (rank) => ({
            holders: ((rows - rank) * 100) + (coinIndex * 10) + 1,
        })),
        newest: rowsFor(coin, coinIndex, 'new', rows, () => ({})),
        top_by_activity: rowsFor(coin, coinIndex, 'trending', rows, (rank) => ({
            actions: ((rows - rank) * 10) + coinIndex + 1,
            daily: [0, rank, 0, coinIndex, 1, 0, rank + coinIndex],
        })),
        top_by_dispenses: rowsFor(coin, coinIndex, 'dispensed', rows, (rank) => ({
            dispenses: ((rows - rank) * 5) + coinIndex + 1,
        })),
        top_by_supply: rowsFor(coin, coinIndex, 'supply', rows, () => ({})),
    };
}
