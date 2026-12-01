/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { describe, expect, it, vi } from 'vitest';

import { fanout } from '../../src/api/fanout.js';

function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((resolvePromise, rejectPromise) => {
        resolve = resolvePromise;
        reject = rejectPromise;
    });

    return { promise, resolve, reject };
}

describe('fanout', () => {
    const coins = ['TBTC', 'TDOGE', 'TLTC'];

    it('returns data for three successful coins in coin order', async () => {
        const result = await fanout(coins, async (coin) => `${coin}-data`);

        expect(result).toEqual([
            { coin: 'TBTC', ok: true, data: 'TBTC-data' },
            { coin: 'TDOGE', ok: true, data: 'TDOGE-data' },
            { coin: 'TLTC', ok: true, data: 'TLTC-data' }
        ]);
    });

    it('keeps successful data when the middle coin rejects', async () => {
        const failure = new Error('TDOGE unavailable');
        const result = await fanout(coins, (coin) => {
            if (coin === 'TDOGE') return Promise.reject(failure);
            return Promise.resolve(`${coin}-data`);
        });

        expect(result).toEqual([
            { coin: 'TBTC', ok: true, data: 'TBTC-data' },
            { coin: 'TDOGE', ok: false, error: failure },
            { coin: 'TLTC', ok: true, data: 'TLTC-data' }
        ]);
    });

    it('counts a synchronous throw as that coin failure', async () => {
        const failure = new Error('bad coin');
        const result = await fanout(coins, (coin) => {
            if (coin === 'TBTC') throw failure;
            return `${coin}-data`;
        });

        expect(result).toEqual([
            { coin: 'TBTC', ok: false, error: failure },
            { coin: 'TDOGE', ok: true, data: 'TDOGE-data' },
            { coin: 'TLTC', ok: true, data: 'TLTC-data' }
        ]);
    });

    it('starts every read before any read settles', async () => {
        const reads = new Map(coins.map((coin) => [coin, deferred()]));
        const readOne = vi.fn((coin) => reads.get(coin).promise);

        const resultPromise = fanout(coins, readOne);

        expect(readOne).toHaveBeenCalledTimes(3);
        expect(readOne.mock.calls.map(([coin]) => coin)).toEqual(coins);

        for (const coin of coins) reads.get(coin).resolve(`${coin}-data`);

        await expect(resultPromise).resolves.toHaveLength(3);
    });

    it('keeps coin order when a later coin settles first', async () => {
        const reads = new Map(coins.map((coin) => [coin, deferred()]));
        const resultPromise = fanout(coins, (coin) => reads.get(coin).promise);

        reads.get('TLTC').resolve('third');
        reads.get('TBTC').resolve('first');
        reads.get('TDOGE').resolve('second');

        await expect(resultPromise).resolves.toEqual([
            { coin: 'TBTC', ok: true, data: 'first' },
            { coin: 'TDOGE', ok: true, data: 'second' },
            { coin: 'TLTC', ok: true, data: 'third' }
        ]);
    });

    it('resolves an empty coin list to an empty result', async () => {
        const readOne = vi.fn();

        await expect(fanout([], readOne)).resolves.toEqual([]);
        expect(readOne).not.toHaveBeenCalled();
    });
});
