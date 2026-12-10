// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const TESTNET_COINS = Object.freeze(['TBTC', 'TLTC', 'TDOGE']);
const TIP_TIME = 1764900000;

const FIGURES = Object.freeze({
    TBTC: Object.freeze({
        used_total: 63,
        registered_total: 0,
        first_action_time: 1756000000,
        last_action_time: 1764890000,
        active: Object.freeze({ h24: 2, d7: 5, d30: 9, d90: 40 }),
    }),
    TLTC: Object.freeze({
        used_total: 6,
        registered_total: 1,
        first_action_time: 1757000000,
        last_action_time: TIP_TIME - (38 * 24 * 60 * 60),
        active: Object.freeze({ h24: 0, d7: 0, d30: 0, d90: 4 }),
    }),
    TDOGE: Object.freeze({
        used_total: 28,
        registered_total: 0,
        first_action_time: 1758000000,
        last_action_time: 1764880000,
        active: Object.freeze({ h24: 4, d7: 11, d30: 12, d90: 42 }),
    }),
});

function newestAddress(coin, rank) {
    if (coin === 'TBTC' && rank === 1) return 'mk39J5Pt7sQ2xT9uVbN4cR8dYvy1aUjJ4';
    return `${coin.toLowerCase()}-address-${rank}`;
}

export function addressStatsBody(coin, { newest = 6 } = {}) {
    const coinIndex = TESTNET_COINS.indexOf(coin);
    if (coinIndex < 0) throw new RangeError(`Unsupported testnet coin: ${coin}`);
    if (!Number.isInteger(newest) || newest < 0 || newest > 6) {
        throw new RangeError('newest must be an integer from zero through six');
    }

    const figures = FIGURES[coin];
    return {
        coin,
        tip: { block: 164400, time: TIP_TIME },
        used_total: figures.used_total,
        registered_total: figures.registered_total,
        first_action_time: figures.first_action_time,
        last_action_time: figures.last_action_time,
        active: { ...figures.active },
        newest: Array.from({ length: newest }, (_, index) => {
            const rank = index + 1;
            return {
                rank,
                address: newestAddress(coin, rank),
                first_action: 'XBRIDGE',
                first_block: 164391 - rank,
                first_time: 1764640000 - (index * 300) - (coinIndex * 100),
                actions: rank + 1,
            };
        }),
    };
}

export function richListBody(coin, rows = 5) {
    if (!TESTNET_COINS.includes(coin)) throw new RangeError(`Unsupported testnet coin: ${coin}`);
    if (!Number.isInteger(rows) || rows < 0) {
        throw new RangeError('rows must be a non-negative integer');
    }

    return {
        tick: 'XCHAIN',
        supply: '3053378.7069607',
        holder_count: 54,
        holders: Array.from({ length: rows }, (_, index) => {
            const rank = index + 1;
            return {
                rank,
                address: rank === 1
                    ? 'mrewards4RQFYoZ5yEv4xr12PzfjDYViks'
                    : `${coin.toLowerCase()}-holder-${rank}`,
                amount: rank === 1 ? '999868' : '50000',
                percent: rank === 1 ? '32.74628194' : '1.63752380',
            };
        }),
    };
}
