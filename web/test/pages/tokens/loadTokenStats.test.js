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

import { loadTokenStats } from '../../../src/pages/tokens/loadTokenStats.js';
import { tokenStatsBody } from '../../fixtures/tokenStats.js';

const COINS = ['TBTC', 'TDOGE', 'TLTC'];

function bodiesWithRows(rows) {
    return new Map(COINS.map((coin) => [coin, tokenStatsBody(coin, rows)]));
}

function expectOneReadPerCoin(readOne) {
    expect(readOne).toHaveBeenCalledTimes(COINS.length);
    for (const coin of COINS) {
        expect(readOne.mock.calls.filter(([calledCoin]) => calledCoin === coin)).toHaveLength(1);
    }
}

describe('loadTokenStats', () => {
    it.each([3, 10])('reads three chains once with %i rows and caps boards at ten', async (rows) => {
        const bodies = bodiesWithRows(rows);
        const readOne = vi.fn((coin) => bodies.get(coin));

        const result = await loadTokenStats({ network: 'testnet', coins: COINS, readOne });

        expectOneReadPerCoin(readOne);
        for (const board of Object.values(result.boards)) {
            expect(board).toHaveLength(Math.min(rows * COINS.length, 10));
        }
    });

    it('merges, sorts, tie-breaks, and re-ranks every board', async () => {
        const bodies = bodiesWithRows(3);
        const selectedCoins = ['TLTC', 'TBTC', 'TDOGE'];
        const scores = {
            TLTC: [90, 60, 30],
            TBTC: [80, 50, 20],
            TDOGE: [70, 40, 10],
        };
        for (const coin of COINS) {
            bodies.get(coin).top_by_holders.forEach((row, index) => {
                row.holders = scores[coin][index];
            });
            bodies.get(coin).top_by_activity.forEach((row) => {
                row.actions = 7;
            });
            bodies.get(coin).top_by_dispenses.forEach((row, index) => {
                row.dispenses = scores[coin][index];
            });
            bodies.get(coin).newest.forEach((row, index) => {
                row.block_time = 300 - (index * 100);
                row.block_index = coin === 'TBTC' ? 30 : coin === 'TDOGE' ? 20 : 10;
            });
        }

        const result = await loadTokenStats({
            network: 'testnet',
            coins: selectedCoins,
            readOne: (coin) => bodies.get(coin),
        });

        const interleavedCoins = ['TLTC', 'TBTC', 'TDOGE', 'TLTC', 'TBTC', 'TDOGE', 'TLTC', 'TBTC', 'TDOGE'];
        expect(result.boards.held.map(({ coin }) => coin)).toEqual(interleavedCoins);
        expect(result.boards.dispensed.map(({ coin }) => coin)).toEqual(interleavedCoins);
        expect(result.boards.new.map(({ coin }) => coin)).toEqual([
            'TBTC', 'TDOGE', 'TLTC', 'TBTC', 'TDOGE', 'TLTC', 'TBTC', 'TDOGE', 'TLTC',
        ]);
        expect(result.boards.trending.map(({ coin }) => coin)).toEqual([
            'TLTC', 'TLTC', 'TLTC', 'TBTC', 'TBTC', 'TBTC', 'TDOGE', 'TDOGE', 'TDOGE',
        ]);
        for (const board of Object.values(result.boards)) {
            expect(board.map(({ rank }) => rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
        }
    });

    it('compares decimal supplies without losing precision', async () => {
        const bodies = bodiesWithRows(1);
        bodies.get('TLTC').top_by_supply[0].supply = '9007199254740993.09';
        bodies.get('TBTC').top_by_supply[0].supply = '90071992547409930';
        bodies.get('TDOGE').top_by_supply[0].supply = '9007199254740993.1';

        const result = await loadTokenStats({
            network: 'testnet',
            coins: ['TLTC', 'TBTC', 'TDOGE'],
            readOne: (coin) => bodies.get(coin),
        });

        expect(result.boards.supply.map(({ coin, supply }) => ({ coin, supply }))).toEqual([
            { coin: 'TBTC', supply: '90071992547409930' },
            { coin: 'TDOGE', supply: '9007199254740993.1' },
            { coin: 'TLTC', supply: '9007199254740993.09' },
        ]);
    });

    it('merges one chain while reading and counting all network chains', async () => {
        const bodies = bodiesWithRows(3);
        const readOne = vi.fn((coin) => bodies.get(coin));

        const result = await loadTokenStats({
            network: 'testnet',
            coins: ['TDOGE'],
            readOne,
        });

        expectOneReadPerCoin(readOne);
        expect(result.coins).toEqual(['TDOGE']);
        expect(result.counts).toEqual({ TBTC: 33, TDOGE: 46, TLTC: 59 });
        expect(Object.values(result.boards).every((board) => (
            board.every(({ coin }) => coin === 'TDOGE')
        ))).toBe(true);
    });

    it('keeps successful boards and records one failed read', async () => {
        const bodies = bodiesWithRows(3);
        const result = await loadTokenStats({
            network: 'testnet',
            coins: COINS,
            readOne: (coin) => {
                if (coin === 'TDOGE') throw new Error('unavailable');
                return bodies.get(coin);
            },
        });

        expect(result.counts).toEqual({ TBTC: 33, TDOGE: null, TLTC: 59 });
        expect(result.failed).toEqual(['TDOGE']);
        expect(Object.values(result.boards).every((board) => (
            board.length === 6 && board.every(({ coin }) => coin !== 'TDOGE')
        ))).toBe(true);
    });

    it('resolves with empty boards when every read fails', async () => {
        const result = await loadTokenStats({
            network: 'testnet',
            coins: COINS,
            readOne: (coin) => Promise.reject(new Error(`${coin} unavailable`)),
        });

        expect(result).toEqual({
            coins: COINS,
            counts: { TBTC: null, TDOGE: null, TLTC: null },
            failed: COINS,
            boards: { held: [], new: [], trending: [], dispensed: [], supply: [] },
            chains: COINS.map((coin) => ({
                coin,
                failed: true,
                tokens: null,
                held: null,
                heldCounting: false,
                newest: null,
                newestCounting: false,
            })),
        });
    });

    it.each([2, 200])('lists each chain with its own first tokens from %i rows in one read', async (rows) => {
        const bodies = bodiesWithRows(rows);
        // Keeps the last chain off the merged boards, which stop at ten rows.
        bodies.get('TLTC').top_by_holders.forEach((row) => { row.holders = 0; });
        const readOne = vi.fn((coin) => bodies.get(coin));

        const { chains } = await loadTokenStats({ network: 'testnet', coins: COINS, readOne });

        expectOneReadPerCoin(readOne);
        expect(chains.map(({ coin, tokens, held, newest }) => [coin, tokens, held.tick, newest.tick]))
            .toEqual([
                ['TLTC', 59, 'TLTC.held.1', 'TLTC.new.1'],
                ['TDOGE', 46, 'TDOGE.held.1', 'TDOGE.new.1'],
                ['TBTC', 33, 'TBTC.held.1', 'TBTC.new.1'],
            ]);
    });

    it('sorts chains by count, then network order, with unknown counts last', async () => {
        const bodies = bodiesWithRows(1);
        bodies.get('TDOGE').tokens_total = 33;
        const tied = await loadTokenStats({
            network: 'testnet', coins: COINS, readOne: (coin) => bodies.get(coin),
        });
        expect(tied.chains.map(({ coin }) => coin)).toEqual(['TLTC', 'TBTC', 'TDOGE']);

        bodies.get('TLTC').tokens_total = null;
        bodies.get('TLTC').top_by_holders = null;
        bodies.get('TDOGE').tokens_total = 0;
        const mixed = await loadTokenStats({
            network: 'testnet',
            coins: COINS,
            readOne: (coin) => {
                if (coin === 'TBTC') throw new Error('unavailable');
                return bodies.get(coin);
            },
        });
        expect(mixed.chains.map(({ coin, failed, tokens, heldCounting }) => (
            [coin, failed, tokens, heldCounting]
        ))).toEqual([
            ['TDOGE', false, 0, false],
            ['TBTC', true, null, false],
            ['TLTC', false, null, true],
        ]);
    });
});
