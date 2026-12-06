// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const TESTNET_BASES = Object.freeze({ TBTC: 'BTC', TLTC: 'LTC', TDOGE: 'DOGE' });

function emptyStates(open = 0) {
    return {
        open,
        cancelling: 0,
        expiring: 0,
        complete: 0,
        cancelled: 0,
        expired: 0,
        invalid: 0,
        unknown: 0,
    };
}

function deterministicPairs(coin, count, now) {
    const base = TESTNET_BASES[coin];
    return Array.from({ length: count }, (_, index) => {
        const rank = index + 1;
        return {
            rank,
            a_coin: base,
            a_tick: `${base}SWAP${rank}`,
            b_coin: base,
            b_tick: `${coin}PAIR${rank}`,
            swaps: count - index,
            last_time: now - (rank * 60),
        };
    });
}

export function swapStatsBody(coin, { pairs = 3, live = 0, now = 1796500000 } = {}) {
    if (!Object.hasOwn(TESTNET_BASES, coin)) throw new RangeError(`Unsupported testnet coin: ${coin}`);
    if (!Number.isInteger(pairs) || pairs < 0) {
        throw new RangeError('pairs must be a non-negative integer');
    }
    if (!Number.isInteger(live) || live < 0) {
        throw new RangeError('live must be a non-negative integer');
    }

    const topPairs = deterministicPairs(coin, pairs, now);
    const complete = topPairs.reduce((sum, pair) => sum + pair.swaps, 0);

    return {
        coin,
        now,
        swaps: {
            total: complete + live,
            live,
            by_state: { ...emptyStates(live), complete },
        },
        next_expiry: live > 0
            ? { action_index: String(5700 + TESTNET_BASES[coin].length), expiration: now + 500000 }
            : null,
        matches: { total: 0, latest: null },
        top_pairs: topPairs,
    };
}

export const MOCKUP_STATS = {
    TBTC: {
        coin: 'TBTC',
        now: 1796500000,
        swaps: {
            total: 1,
            live: 0,
            by_state: { ...emptyStates(), invalid: 1 },
        },
        next_expiry: null,
        matches: { total: 0, latest: null },
        top_pairs: [
            {
                rank: 1,
                a_coin: 'BTC',
                a_tick: 'BTCSWAP',
                b_coin: 'BTC',
                b_tick: 'XCHAIN',
                swaps: 1,
                last_time: 1787000000,
            },
        ],
    },
    TLTC: {
        coin: 'TLTC',
        now: 1796500000,
        swaps: {
            total: 1,
            live: 0,
            by_state: { ...emptyStates(), complete: 1 },
        },
        next_expiry: null,
        matches: { total: 0, latest: null },
        top_pairs: [
            {
                rank: 1,
                a_coin: 'LTC',
                a_tick: 'PLGDOGE',
                b_coin: 'LTC',
                b_tick: 'PLGTEST',
                swaps: 1,
                last_time: 1791300000,
            },
        ],
    },
    TDOGE: {
        coin: 'TDOGE',
        now: 1796500000,
        swaps: {
            total: 14,
            live: 0,
            by_state: { ...emptyStates(), complete: 11, cancelled: 3 },
        },
        next_expiry: null,
        matches: {
            total: 5,
            latest: {
                action_index: '5685',
                block_index: 68017543,
                block_time: 1792791533,
                give_action_index: '5682',
                get_action_index: '5681',
                give_coin: 'DOGE',
                give_tick: 'MGRTEST',
                give_amount: '1',
                get_coin: 'DOGE',
                get_tick: 'DOGESWAP',
                get_amount: '1',
                give_ownership: false,
                get_ownership: false,
                memo: 'QA rematch 46 B',
            },
        },
        top_pairs: [
            {
                rank: 1,
                a_coin: 'DOGE',
                a_tick: 'DOGESWAP',
                b_coin: 'DOGE',
                b_tick: 'MGRTEST',
                swaps: 9,
                last_time: 1792791275,
            },
            {
                rank: 2,
                a_coin: 'DOGE',
                a_tick: 'CHIGUIREITOR',
                b_coin: 'DOGE',
                b_tick: 'VILLAR',
                swaps: 2,
                last_time: 1791067539,
            },
            {
                rank: 3,
                a_coin: 'DOGE',
                a_tick: 'DOGESWAP',
                b_coin: 'DOGE',
                b_tick: 'SWAPTEST',
                swaps: 2,
                last_time: 1789173000,
            },
            {
                rank: 4,
                a_coin: 'DOGE',
                a_tick: 'DOGESWAP',
                b_coin: 'DOGE',
                b_tick: 'VILLAR',
                swaps: 1,
                last_time: 1788000000,
            },
        ],
    },
};
