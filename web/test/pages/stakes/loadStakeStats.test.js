// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it, vi } from 'vitest';

import { loadStakeStats } from '../../../src/pages/stakes/loadStakeStats.js';
import {
    stakeListBody,
    stakingStatsBody,
    unstakeListBody,
} from '../../fixtures/stakingStats.js';

const COINS = ['TBTC', 'TDOGE', 'TLTC'];
const TBTC_SOURCE = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';

function readers(scale = 1) {
    const readStats = vi.fn((coin) => stakingStatsBody(coin, scale));
    const readLatest = vi.fn((kind, coin) => {
        const total = stakingStatsBody(coin, scale)[kind === 'stakes' ? 'stake_rows' : 'unstakes'].rows;
        return kind === 'stakes' ? stakeListBody(coin, total) : unstakeListBody(coin, total);
    });
    return { readStats, readLatest };
}

function expectStatsReadOnce(readStats) {
    expect(readStats).toHaveBeenCalledTimes(3);
    expect(readStats.mock.calls).toEqual(COINS.map((coin) => [coin]));
}

function expectNetworkLatestReads(readLatest) {
    expect(readLatest.mock.calls).toEqual([
        ['stakes', 'TBTC'],
        ['stakes', 'TDOGE'],
        ['unstakes', 'TBTC'],
    ]);
}

describe('loadStakeStats', () => {
    it('returns the exact testnet network shape', async () => {
        const { readStats, readLatest } = readers();

        const result = await loadStakeStats({
            network: 'testnet',
            coins: COINS,
            readStats,
            readLatest,
        });

        expect(result).toEqual({
            coins: COINS,
            failed: [],
            byChain: { TBTC: 19, TDOGE: 1, TLTC: 0 },
            stakeRows: 20,
            validRows: 18,
            deactivatedRows: 6,
            stakers: 13,
            stakerCoins: ['TBTC'],
            unstakes: { rows: 7, completed: 6, cooling: 0, invalid: 1, other: 0 },
            months: [
                { month: '2026-08', stakes: 6, unstakes: 1 },
                { month: '2026-09', stakes: 13, unstakes: 5 },
                { month: '2026-10', stakes: 1, unstakes: 1 },
                { month: '2026-11', stakes: 0, unstakes: 0 },
                { month: '2026-12', stakes: 0, unstakes: 0 },
            ],
            latestStake: {
                coin: 'TBTC',
                source: TBTC_SOURCE,
                status: 'valid',
                amount: '100',
                block_index: 156284,
                timestamp: 1791763200,
            },
            latestUnstake: {
                coin: 'TBTC',
                source: TBTC_SOURCE,
                status: 'completed',
                amount: '25000',
                block_index: 155412,
                timestamp: 1791244800,
                cooldown_end_block: 156412,
                tip: 165028,
            },
        });
        expectStatsReadOnce(readStats);
        expectNetworkLatestReads(readLatest);
    });

    it.each([1, 50])('uses the same minimal latest reads at scale %i', async (scale) => {
        const { readStats, readLatest } = readers(scale);

        const result = await loadStakeStats({ network: 'testnet', coins: COINS, readStats, readLatest });

        expect(result.stakeRows).toBe(20 * scale);
        expect(result.unstakes.rows).toBe(7 * scale);
        expectStatsReadOnce(readStats);
        expectNetworkLatestReads(readLatest);
    });

    it('scopes a chain view to TBTC while retaining all by-chain counts', async () => {
        const { readStats, readLatest } = readers();

        const result = await loadStakeStats({
            network: 'testnet',
            coins: ['TBTC'],
            readStats,
            readLatest,
        });

        expect(result.byChain).toEqual({ TBTC: 19, TDOGE: 1, TLTC: 0 });
        expect(result.stakeRows).toBe(19);
        expect(result.validRows).toBe(18);
        expect(result.stakers).toBe(13);
        expect(result.months[1]).toEqual({ month: '2026-09', stakes: 12, unstakes: 5 });
        expect(readLatest.mock.calls).toEqual([
            ['stakes', 'TBTC'],
            ['unstakes', 'TBTC'],
        ]);
        expectStatsReadOnce(readStats);
    });

    it('does no latest reads and trims all-zero months for TLTC', async () => {
        const { readStats, readLatest } = readers();

        const result = await loadStakeStats({
            network: 'testnet',
            coins: ['TLTC'],
            readStats,
            readLatest,
        });

        expect(result).toMatchObject({
            coins: ['TLTC'],
            stakeRows: 0,
            validRows: 0,
            deactivatedRows: 0,
            stakers: 0,
            stakerCoins: [],
            unstakes: { rows: 0, completed: 0, cooling: 0, invalid: 0, other: 0 },
            months: [],
            latestStake: null,
            latestUnstake: null,
        });
        expect(readLatest).not.toHaveBeenCalled();
    });

    it('sums matching months and removes only leading all-zero months', async () => {
        const { readStats, readLatest } = readers();

        const result = await loadStakeStats({
            network: 'testnet',
            coins: ['TDOGE', 'TBTC'],
            readStats,
            readLatest,
        });

        expect(result.months).toEqual([
            { month: '2026-08', stakes: 6, unstakes: 1 },
            { month: '2026-09', stakes: 13, unstakes: 5 },
            { month: '2026-10', stakes: 1, unstakes: 1 },
            { month: '2026-11', stakes: 0, unstakes: 0 },
            { month: '2026-12', stakes: 0, unstakes: 0 },
        ]);
        expect(result.stakerCoins).toEqual(['TBTC']);
    });

    it('skips one failed stats read in aggregates and records it', async () => {
        const { readStats, readLatest } = readers();
        readStats.mockImplementation((coin) => {
            if (coin === 'TDOGE') throw new Error('unavailable');
            return stakingStatsBody(coin);
        });

        const result = await loadStakeStats({ network: 'testnet', coins: COINS, readStats, readLatest });

        expect(result.failed).toEqual(['TDOGE']);
        expect(result.byChain).toEqual({ TBTC: 19, TDOGE: null, TLTC: 0 });
        expect(result.stakeRows).toBe(19);
        expect(result.months[1]).toEqual({ month: '2026-09', stakes: 12, unstakes: 5 });
        expect(readLatest.mock.calls).toEqual([
            ['stakes', 'TBTC'],
            ['unstakes', 'TBTC'],
        ]);
    });

    it('resolves null figures when all stats reads fail', async () => {
        const readStats = vi.fn((coin) => Promise.reject(new Error(`${coin} unavailable`)));
        const readLatest = vi.fn();

        const result = await loadStakeStats({ network: 'testnet', coins: COINS, readStats, readLatest });

        expect(result).toEqual({
            coins: COINS,
            failed: COINS,
            byChain: { TBTC: null, TDOGE: null, TLTC: null },
            stakeRows: null,
            validRows: null,
            deactivatedRows: null,
            stakers: null,
            stakerCoins: [],
            unstakes: null,
            months: [],
            latestStake: null,
            latestUnstake: null,
        });
        expect(readLatest).not.toHaveBeenCalled();
    });

    it('returns null figures for a failed TBTC chain view while keeping answered chains', async () => {
        const { readStats, readLatest } = readers();
        readStats.mockImplementation((coin) => {
            if (coin === 'TBTC') return Promise.reject(new Error('unavailable'));
            return stakingStatsBody(coin);
        });

        const result = await loadStakeStats({
            network: 'testnet',
            coins: ['TBTC'],
            readStats,
            readLatest,
        });

        expect(result).toEqual({
            coins: ['TBTC'],
            failed: ['TBTC'],
            byChain: { TBTC: null, TDOGE: 1, TLTC: 0 },
            stakeRows: null,
            validRows: null,
            deactivatedRows: null,
            stakers: null,
            stakerCoins: [],
            unstakes: null,
            months: [],
            latestStake: null,
            latestUnstake: null,
        });
        expect(readLatest).not.toHaveBeenCalled();
    });

    it('skips a failed latest read without rejecting', async () => {
        const { readStats, readLatest } = readers();
        readLatest.mockImplementation((kind, coin) => {
            if (kind === 'stakes' && coin === 'TBTC') throw new Error('unavailable');
            const total = stakingStatsBody(coin)[kind === 'stakes' ? 'stake_rows' : 'unstakes'].rows;
            return kind === 'stakes' ? stakeListBody(coin, total) : unstakeListBody(coin, total);
        });

        const result = await loadStakeStats({ network: 'testnet', coins: COINS, readStats, readLatest });

        expect(result.latestStake).toMatchObject({ coin: 'TDOGE', block_index: 800000 });
        expect(result.latestUnstake).toMatchObject({ coin: 'TBTC', tip: 165028 });
        expect(result.failed).toEqual([]);
        expectNetworkLatestReads(readLatest);
    });
});
