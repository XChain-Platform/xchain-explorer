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

import { describe, expect, it } from 'vitest';

import { createApiClient } from '../../src/api/client.js';
import { loadHome } from '../../src/pages/home/loadHome.js';
import { statCards } from '../../src/pages/home/statCards.js';
import { createFetchCounter } from '../helpers/fetchCounter.js';

function bodyFor(url) {
    if (url.includes('/api/home?')) {
        return {
            network: {
                coin: { price: { usd: '60000.00' } },
                fee: { low: '3' },
                network: { block: '5500000' },
                totals: { tokens: 3 },
            },
            actionsTotal: 10,
            blocks: { total: 0, data: [] },
            history: { total: 0, data: [] },
        };
    }
    if (url.endsWith('/api/network')) {
        return {
            coin: { price: { usd: '60000.00' } },
            fee: { low: '3' },
            network: { block: '5500000' },
            totals: { tokens: 3 },
        };
    }
    if (url.includes('/api/actions?')) return { total: 10, data: [] };
    if (url.includes('/api/token/')) {
        return { market: { price: '1', floor: '0.5' } };
    }
    return { data: [] };
}

async function run(coins) {
    const counter = createFetchCounter((url) => ({ body: bodyFor(url) }));
    const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });
    const result = await loadHome(client, 'testnet', coins);
    return { counter, result };
}

describe('loadHome selected coins', () => {
    it('reads only TDOGE and skips the XCHAIN token', async () => {
        const { counter, result } = await run(['TDOGE']);

        expect(counter.urls()).toEqual([
            '/TDOGE/api/home?limit=10&view=summary',
            '/TDOGE/api/price_snapshots?limit=100',
            '/TDOGE/api/pending?view=summary',
        ]);
        expect(result.chains.map(({ coin }) => coin)).toEqual(['TDOGE']);
        expect(result.xchain).toEqual({ ok: false, skipped: true });
    });

    it('orders a selected list by the network and reads XCHAIN for TBTC', async () => {
        const { counter, result } = await run(['TLTC', 'TBTC']);

        expect(result.chains.map(({ coin }) => coin)).toEqual(['TBTC', 'TLTC']);
        expect(counter.urls()).toEqual([
            '/TBTC/api/home?limit=10&view=summary',
            '/TLTC/api/home?limit=10&view=summary',
            '/TBTC/api/token/XCHAIN',
            '/TBTC/api/price_snapshots?limit=100',
            '/TBTC/api/pending?view=summary',
            '/TLTC/api/pending?view=summary',
        ]);
        expect(statCards(result)[1].sub).toBe('Across BTC and LTC');
    });

    it.each([
        ['a coin from another network', ['BTC']],
        ['an empty list', []],
    ])('rejects %s', async (_case, coins) => {
        const counter = createFetchCounter((url) => ({ body: bodyFor(url) }));
        const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });

        await expect(loadHome(client, 'testnet', coins)).rejects.toBeInstanceOf(RangeError);
        expect(counter.count()).toBe(0);
    });

    it('builds single-chain cards using the selected coin base', async () => {
        const { result } = await run(['TDOGE']);
        const cards = statCards(result);

        expect(cards[0]).toEqual({ label: 'XCHAIN price', value: null, sub: null });
        expect(cards[1].sub).toBe('On DOGE');
        expect(cards[3]).toEqual({
            label: 'Latest blocks',
            value: { base: 'DOGE', coin: 'TDOGE', height: 5500000 },
            sub: [],
        });
        expect(cards[4]).toEqual({
            label: 'Fees',
            value: { base: 'DOGE', amount: '3', unit: 'koinu/byte' },
            sub: [],
        });
    });
});
