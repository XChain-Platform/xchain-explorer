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
    compareDecimal,
    loadMarketStats,
    mergeMarketStats,
} from '../../../src/pages/markets/marketStats.js';
import { MARKET_STATS, MARKET_STATS_ACTIVE_TDOGE } from '../../fixtures/marketStats.js';

const COINS = ['TBTC', 'TLTC', 'TDOGE'];

function loaded(coin, stats = MARKET_STATS[coin]) {
    return { coin, stats, error: null };
}

function pairNames(rows) {
    return rows.map(({ tick1, tick2 }) => `${tick1}/${tick2}`);
}

describe('compareDecimal', () => {
    it.each([
        ['-2', '-1', -1],
        ['-0.00002', '0', -1],
        ['+1', '1', 0],
        ['100000000000000000000.5', '99999999999999999999.9', 1],
        ['0.00002', '0.000019999999999999999', 1],
        ['001.2300', '1.23', 0],
        ['5.09', '5.1', -1],
    ])('compares %s with %s exactly', (left, right, expected) => {
        expect(compareDecimal(left, right)).toBe(expected);
        expect(compareDecimal(right, left)).toBe(expected === 0 ? 0 : -expected);
    });
});

describe('mergeMarketStats', () => {
    it('merges three chains in display order', () => {
        const merged = mergeMarketStats([
            loaded('TDOGE'),
            loaded('TBTC'),
            loaded('TLTC'),
        ]);

        expect(CHAIN_ORDER).toEqual(['BTC', 'LTC', 'DOGE']);
        expect(merged.coins).toEqual(COINS);
        expect(merged.failed).toEqual([]);
        expect(merged.counts).toEqual({ listed: 12, priced: 6, active: 0, fills: 10 });
        expect(merged.byChain).toEqual({
            listed: [
                { coin: 'TBTC', value: 4 },
                { coin: 'TLTC', value: 1 },
                { coin: 'TDOGE', value: 7 },
            ],
            fills: [
                { coin: 'TBTC', value: 2 },
                { coin: 'TLTC', value: 0 },
                { coin: 'TDOGE', value: 8 },
            ],
            nativeVolume: COINS.map((coin) => ({ coin, value: '0' })),
        });
        expect(pairNames(merged.priced)).toEqual([
            'CARDRARE/BTC',
            'CARDCOMMON/JAVIERTEST',
            'VILLAR/CHIGUIREITOR',
            'DOGESWAP/MGRTEST',
            'SWAPTEST/DOGE',
            'DOGESWAP/DOGE',
        ]);
        expect(pairNames(merged.newest)).toEqual([
            'XCHAIN/BTC',
            'CARDRARE/BTC',
            'PLGTEST/LTC',
            'DOGE/PLGDOGE',
            'DOGE/XCHAIN',
        ]);
        expect(merged.lastTrade).toEqual({
            ...MARKET_STATS.TDOGE.last_trade,
            coin: 'TDOGE',
        });
        expect([...merged.priced, ...merged.newest].every(({ coin }) => coin)).toBe(true);
    });

    it('sorts active volume and movers by exact decimal magnitude', () => {
        const lowerChainTie = {
            ...MARKET_STATS.TBTC,
            top_volume: [{
                ...MARKET_STATS_ACTIVE_TDOGE.top_volume[1],
                id: 30,
                tick1: 'TIED',
                tick2: 'BTC',
            }],
            movers: [{
                ...MARKET_STATS_ACTIVE_TDOGE.movers[1],
                id: 30,
                tick1: 'TIED',
                tick2: 'BTC',
            }],
        };
        const merged = mergeMarketStats([
            loaded('TDOGE', MARKET_STATS_ACTIVE_TDOGE),
            loaded('TBTC', lowerChainTie),
        ]);

        expect(pairNames(merged.topVolume)).toEqual([
            'VILLAR/CHIGUIREITOR',
            'TIED/BTC',
            'SWAPTEST/DOGE',
        ]);
        expect(pairNames(merged.movers)).toEqual([
            'VILLAR/CHIGUIREITOR',
            'TIED/BTC',
            'SWAPTEST/DOGE',
        ]);
        expect(merged.counts.active).toBe(2);
        expect(merged.byChain.nativeVolume).toEqual([
            { coin: 'TBTC', value: '0' },
            { coin: 'TDOGE', value: '4' },
        ]);
    });

    it('keeps five newest rows when one chain loaded', () => {
        const merged = mergeMarketStats([loaded('TDOGE')]);

        expect(merged.newest).toHaveLength(5);
        expect(pairNames(merged.newest)).toEqual([
            'DOGE/PLGDOGE',
            'DOGE/XCHAIN',
            'WSIXFIVEOHUP/XCHAIN',
            'VILLAR/CHIGUIREITOR',
            'DOGESWAP/MGRTEST',
        ]);
    });

    it('uses action index to break equal last-trade times', () => {
        const newerAction = {
            ...MARKET_STATS.TBTC,
            last_trade: {
                ...MARKET_STATS.TBTC.last_trade,
                block_time: MARKET_STATS.TDOGE.last_trade.block_time,
                action_index: MARKET_STATS.TDOGE.last_trade.action_index + 1,
            },
        };
        const merged = mergeMarketStats([loaded('TDOGE'), loaded('TBTC', newerAction)]);

        expect(merged.lastTrade.coin).toBe('TBTC');
    });
});

describe('loadMarketStats', () => {
    it('starts exactly one read per coin and returns chains in display order', async () => {
        const pending = new Map();
        const client = {
            read: vi.fn((resource, { COIN }) => new Promise((resolve) => {
                pending.set(COIN, resolve);
            })),
        };

        const resultPromise = loadMarketStats({ client, coins: ['TDOGE', 'TLTC', 'TBTC'] });
        expect(client.read).toHaveBeenCalledTimes(3);
        expect(client.read.mock.calls.map(([resource, variables]) => [resource, variables])).toEqual([
            ['marketStats', { COIN: 'TBTC' }],
            ['marketStats', { COIN: 'TLTC' }],
            ['marketStats', { COIN: 'TDOGE' }],
        ]);
        for (const coin of COINS) pending.get(coin)(MARKET_STATS[coin]);

        const result = await resultPromise;
        expect(result.chains.map(({ coin }) => coin)).toEqual(COINS);
        expect(result.merged.counts.listed).toBe(12);
    });

    it('records a failed chain while merging successful chains', async () => {
        const failure = new Error('LTC unavailable');
        const client = {
            read: vi.fn((resource, { COIN }) => {
                if (COIN === 'TLTC') return Promise.reject(failure);
                return MARKET_STATS[COIN];
            }),
        };

        const result = await loadMarketStats({ client, coins: COINS });

        expect(result.chains[1]).toEqual({ coin: 'TLTC', stats: null, error: failure });
        expect(result.merged.coins).toEqual(['TBTC', 'TDOGE']);
        expect(result.merged.failed).toEqual(['TLTC']);
        expect(result.merged.counts).toEqual({ listed: 11, priced: 6, active: 0, fills: 10 });
    });

    it('never rejects and returns a null merge when every read fails', async () => {
        const client = {
            read: vi.fn((resource, { COIN }) => {
                throw new Error(`${COIN} unavailable`);
            }),
        };

        const result = await loadMarketStats({ client, coins: COINS });

        expect(client.read).toHaveBeenCalledTimes(3);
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
});
