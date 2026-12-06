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

import {
    CHAIN_ORDER,
    loadSwapsLanding,
    mergeSwapStats,
} from '../../../src/pages/swaps/swapsLandingData.js';
import { MOCKUP_STATS, swapStatsBody } from '../../fixtures/swapStats.js';

const COINS = ['TBTC', 'TLTC', 'TDOGE'];

function successfulChains(bodies = MOCKUP_STATS) {
    return COINS.map((coin) => ({ coin, stats: bodies[coin], error: null }));
}

function latest(blockTime, actionIndex) {
    return {
        action_index: actionIndex,
        block_index: 100,
        block_time: blockTime,
        give_action_index: '10',
        get_action_index: '11',
        give_coin: 'BTC',
        give_tick: 'A',
        give_amount: '1',
        get_coin: 'BTC',
        get_tick: 'B',
        get_amount: '2',
        give_ownership: false,
        get_ownership: false,
        memo: null,
    };
}

describe('swaps landing data', () => {
    it('exports the mockup chain order', () => {
        expect(CHAIN_ORDER).toEqual(['BTC', 'LTC', 'DOGE']);
    });

    it.each([1, 5])('reads each network and chain coin exactly once with %i pairs', async (pairs) => {
        const bodies = Object.fromEntries(COINS.map((coin) => [coin, swapStatsBody(coin, { pairs })]));
        const networkRead = vi.fn((resource, { COIN }) => bodies[COIN]);

        const network = await loadSwapsLanding({
            client: { read: networkRead },
            coins: ['TDOGE', 'TBTC', 'TLTC'],
        });

        expect(networkRead).toHaveBeenCalledTimes(3);
        for (const coin of COINS) {
            expect(networkRead.mock.calls.filter((call) => (
                call[0] === 'swapStats' && call[1]?.COIN === coin
            ))).toHaveLength(1);
        }
        expect(network.chains.map(({ coin }) => coin)).toEqual(COINS);
        expect(network.merged.top_pairs).toHaveLength(Math.min(pairs * COINS.length, 5));

        const chainRead = vi.fn((resource, { COIN }) => bodies[COIN]);
        const chain = await loadSwapsLanding({
            client: { read: chainRead },
            coins: ['TLTC'],
        });

        expect(chainRead).toHaveBeenCalledTimes(1);
        expect(chainRead).toHaveBeenCalledWith('swapStats', { COIN: 'TLTC' });
        expect(chain.chains).toEqual([{ coin: 'TLTC', stats: bodies.TLTC, error: null }]);
        expect(chain.merged.coins).toEqual(['TLTC']);
        expect(chain.merged.top_pairs).toHaveLength(pairs);
    });

    it('starts every read before waiting for any response', async () => {
        const pending = [];
        const read = vi.fn((resource, { COIN }) => new Promise((resolve) => {
            pending.push(() => resolve(MOCKUP_STATS[COIN]));
        }));

        const loading = loadSwapsLanding({ client: { read }, coins: COINS });
        await Promise.resolve();
        expect(read).toHaveBeenCalledTimes(3);
        pending.forEach((resolve) => resolve());
        await expect(loading).resolves.toMatchObject({ merged: { total: 16 } });
    });

    it('merges the three mockup bodies into the network summary', () => {
        expect(mergeSwapStats(successfulChains())).toEqual({
            coins: COINS,
            failed: [],
            counts: { TBTC: 1, TLTC: 1, TDOGE: 14 },
            total: 16,
            live: 0,
            by_state: {
                open: 0,
                cancelling: 0,
                expiring: 0,
                complete: 12,
                cancelled: 3,
                expired: 0,
                invalid: 1,
                unknown: 0,
            },
            next_expiry: null,
            matches_total: 5,
            latest_match: {
                coin: 'TDOGE',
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
            top_pairs: [
                {
                    rank: 1,
                    coin: 'TDOGE',
                    a_coin: 'DOGE',
                    a_tick: 'DOGESWAP',
                    b_coin: 'DOGE',
                    b_tick: 'MGRTEST',
                    swaps: 9,
                    last_time: 1792791275,
                },
                {
                    rank: 2,
                    coin: 'TDOGE',
                    a_coin: 'DOGE',
                    a_tick: 'CHIGUIREITOR',
                    b_coin: 'DOGE',
                    b_tick: 'VILLAR',
                    swaps: 2,
                    last_time: 1791067539,
                },
                {
                    rank: 3,
                    coin: 'TDOGE',
                    a_coin: 'DOGE',
                    a_tick: 'DOGESWAP',
                    b_coin: 'DOGE',
                    b_tick: 'SWAPTEST',
                    swaps: 2,
                    last_time: 1789173000,
                },
                {
                    rank: 4,
                    coin: 'TLTC',
                    a_coin: 'LTC',
                    a_tick: 'PLGDOGE',
                    b_coin: 'LTC',
                    b_tick: 'PLGTEST',
                    swaps: 1,
                    last_time: 1791300000,
                },
                {
                    rank: 5,
                    coin: 'TDOGE',
                    a_coin: 'DOGE',
                    a_tick: 'DOGESWAP',
                    b_coin: 'DOGE',
                    b_tick: 'VILLAR',
                    swaps: 1,
                    last_time: 1788000000,
                },
            ],
        });
    });

    it('picks timed entries by value and breaks ties by chain order', () => {
        const bodies = Object.fromEntries(COINS.map((coin) => [coin, swapStatsBody(coin, { live: 1 })]));
        bodies.TBTC.next_expiry = { action_index: 'btc-expiry', expiration: 200 };
        bodies.TLTC.next_expiry = { action_index: 'ltc-expiry', expiration: 100 };
        bodies.TDOGE.next_expiry = { action_index: 'doge-expiry', expiration: 100 };
        bodies.TBTC.matches = { total: 1, latest: latest(300, 'btc-latest') };
        bodies.TLTC.matches = { total: 1, latest: latest(400, 'ltc-latest') };
        bodies.TDOGE.matches = { total: 1, latest: latest(400, 'doge-latest') };

        const merged = mergeSwapStats(successfulChains(bodies).reverse());

        expect(merged.next_expiry).toEqual({
            coin: 'TLTC',
            action_index: 'ltc-expiry',
            expiration: 100,
        });
        expect(merged.latest_match).toEqual({
            coin: 'TLTC',
            ...bodies.TLTC.matches.latest,
        });
    });

    it('sorts, re-ranks, and cuts generated pairs at five', () => {
        const bodies = Object.fromEntries(COINS.map((coin) => [
            coin,
            swapStatsBody(coin, { pairs: 5, now: 1000 }),
        ]));
        for (const coin of COINS) {
            bodies[coin].top_pairs.forEach((pair) => {
                pair.swaps = 1;
                pair.last_time = 100;
            });
        }

        const merged = mergeSwapStats(successfulChains(bodies).reverse());

        expect(merged.top_pairs).toHaveLength(5);
        expect(merged.top_pairs.map(({ coin, rank }) => ({ coin, rank }))).toEqual([
            { coin: 'TBTC', rank: 1 },
            { coin: 'TBTC', rank: 2 },
            { coin: 'TBTC', rank: 3 },
            { coin: 'TBTC', rank: 4 },
            { coin: 'TBTC', rank: 5 },
        ]);
    });

    it('keeps successful chains and records one failed read', async () => {
        const error = new Error('litecoin unavailable');
        const read = vi.fn((resource, { COIN }) => {
            if (COIN === 'TLTC') throw error;
            return MOCKUP_STATS[COIN];
        });

        const result = await loadSwapsLanding({ client: { read }, coins: COINS });

        expect(result.chains).toEqual([
            { coin: 'TBTC', stats: MOCKUP_STATS.TBTC, error: null },
            { coin: 'TLTC', stats: null, error },
            { coin: 'TDOGE', stats: MOCKUP_STATS.TDOGE, error: null },
        ]);
        expect(result.merged.failed).toEqual(['TLTC']);
        expect(result.merged.counts).toEqual({ TBTC: 1, TDOGE: 14 });
        expect(result.merged.total).toBe(15);
        expect(result.merged.by_state).toMatchObject({ complete: 11, cancelled: 3, invalid: 1 });
        expect(result.merged.matches_total).toBe(5);
    });

    it('resolves with a null merge when every read fails', async () => {
        const result = await loadSwapsLanding({
            client: { read: (resource, { COIN }) => Promise.reject(new Error(`${COIN} unavailable`)) },
            coins: COINS,
        });

        expect(result.chains.map(({ coin, stats, error }) => ({
            coin,
            stats,
            error: error.message,
        }))).toEqual(COINS.map((coin) => ({
            coin,
            stats: null,
            error: `${coin} unavailable`,
        })));
        expect(result.merged).toBeNull();
    });

    it('merges one chain into the same summary shape', async () => {
        const read = vi.fn(() => MOCKUP_STATS.TDOGE);

        const result = await loadSwapsLanding({ client: { read }, coins: ['TDOGE'] });

        expect(read).toHaveBeenCalledOnce();
        expect(result.merged).toMatchObject({
            coins: ['TDOGE'],
            failed: [],
            counts: { TDOGE: 14 },
            total: 14,
            live: 0,
            matches_total: 5,
            latest_match: { coin: 'TDOGE', action_index: '5685' },
        });
        expect(result.merged.top_pairs.map(({ coin }) => coin)).toEqual([
            'TDOGE', 'TDOGE', 'TDOGE', 'TDOGE',
        ]);
    });
});
