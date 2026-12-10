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
const SOURCES = Object.freeze({
    TBTC: 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl',
    TDOGE: 'nZK6wWrAm7uQJAPDrHaoQ1FBFZpZDeu7aK',
    TLTC: 'tltc1qg4kce7kqpj4dr0v80j0vmc3wcv4x3czgzg9kqa',
});

const COUNTS = Object.freeze({
    TBTC: Object.freeze({
        tip: 165028,
        stakes: 19,
        valid: 18,
        deactivated: 6,
        stakers: 13,
        unstakes: 7,
        completed: 6,
        cooling: 0,
        invalid: 1,
        other: 0,
    }),
    TDOGE: Object.freeze({
        tip: 812345,
        stakes: 1,
        valid: 0,
        deactivated: 0,
        stakers: 0,
        unstakes: 0,
        completed: 0,
        cooling: 0,
        invalid: 0,
        other: 0,
    }),
    TLTC: Object.freeze({
        tip: 456789,
        stakes: 0,
        valid: 0,
        deactivated: 0,
        stakers: 0,
        unstakes: 0,
        completed: 0,
        cooling: 0,
        invalid: 0,
        other: 0,
    }),
});

function checkedCoin(coin) {
    if (!TESTNET_COINS.includes(coin)) throw new RangeError(`Unsupported testnet coin: ${coin}`);
    return COUNTS[coin];
}

function monthCounts(coin, month) {
    if (coin === 'TBTC') {
        if (month === 8) return [6, 1];
        if (month === 9) return [12, 5];
        if (month === 10) return [1, 1];
    }
    if (coin === 'TDOGE' && month === 9) return [1, 0];
    return [0, 0];
}

export function stakingStatsBody(coin, scale = 1) {
    const values = checkedCoin(coin);
    if (!Number.isFinite(scale) || scale < 0) throw new RangeError('scale must be non-negative');
    const scaled = (value) => value * scale;

    return {
        tip: values.tip,
        stake_rows: { rows: scaled(values.stakes) },
        valid: {
            rows: scaled(values.valid),
            deactivated_rows: scaled(values.deactivated),
            stakers: scaled(values.stakers),
        },
        unstakes: {
            rows: scaled(values.unstakes),
            completed_rows: scaled(values.completed),
            cooling_rows: scaled(values.cooling),
            invalid_rows: scaled(values.invalid),
            other_rows: scaled(values.other),
        },
        series: {
            months: Array.from({ length: 12 }, (_, index) => {
                const month = index + 1;
                const [stakes, unstakes] = monthCounts(coin, month);
                return {
                    month: `2026-${String(month).padStart(2, '0')}`,
                    start_time: Date.UTC(2026, index, 1) / 1000,
                    stakes: scaled(stakes),
                    unstakes: scaled(unstakes),
                };
            }),
        },
    };
}

function listBody(row, total) {
    return {
        data: row && Number(total) > 0 ? [row] : [],
        next_before: null,
        total,
        runtime: '0ms',
    };
}

export function stakeListBody(coin, total) {
    checkedCoin(coin);
    const rows = {
        TBTC: {
            source: SOURCES.TBTC,
            status: 'valid',
            amount: '100',
            block_index: '156284',
            timestamp: '1791763200',
        },
        TDOGE: {
            source: SOURCES.TDOGE,
            status: 'invalid: ACTION (BTC only)',
            amount: '50',
            block_index: '800000',
            timestamp: '1790000000',
        },
    };
    return listBody(rows[coin], total);
}

export function unstakeListBody(coin, total) {
    checkedCoin(coin);
    const rows = {
        TBTC: {
            source: SOURCES.TBTC,
            status: 'completed',
            amount: '25000',
            block_index: '155412',
            timestamp: '1791244800',
            cooldown_end_block: '156412',
        },
    };
    return listBody(rows[coin], total);
}
