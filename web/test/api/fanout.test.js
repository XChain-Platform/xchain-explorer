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

describe('fanout', () => {
    const coins = ['TBTC', 'TDOGE', 'TLTC'];

    it('starts every coin read in parallel and preserves coin order', async () => {
        const resolvers = new Map();
        const readOne = vi.fn((coin) => new Promise((resolve) => resolvers.set(coin, resolve)));

        const resultPromise = fanout(coins, readOne);
        expect(readOne.mock.calls.map(([coin]) => coin)).toEqual(coins);

        resolvers.get('TLTC')('litecoin');
        resolvers.get('TBTC')('bitcoin');
        resolvers.get('TDOGE')('dogecoin');

        await expect(resultPromise).resolves.toEqual([
            { coin: 'TBTC', ok: true, data: 'bitcoin' },
            { coin: 'TDOGE', ok: true, data: 'dogecoin' },
            { coin: 'TLTC', ok: true, data: 'litecoin' },
        ]);
    });

    it('keeps two successful chains when one chain fails', async () => {
        const failure = new Error('TDOGE unavailable');
        const result = await fanout(coins, (coin) => (
            coin === 'TDOGE' ? Promise.reject(failure) : Promise.resolve(coin)
        ));

        expect(result).toEqual([
            { coin: 'TBTC', ok: true, data: 'TBTC' },
            { coin: 'TDOGE', ok: false, error: failure },
            { coin: 'TLTC', ok: true, data: 'TLTC' },
        ]);
    });

    it('contains a synchronous failure to its chain', async () => {
        const failure = new Error('invalid read');
        const result = await fanout(coins, (coin) => {
            if (coin === 'TBTC') throw failure;
            return coin;
        });

        expect(result[0]).toEqual({ coin: 'TBTC', ok: false, error: failure });
        expect(result.slice(1).every(({ ok }) => ok)).toBe(true);
    });
});
