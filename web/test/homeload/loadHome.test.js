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
import { checkPageLoad } from '../helpers/loadCheck.js';

const COINS = ['TBTC', 'TDOGE', 'TLTC'];
const EXPECTED_URLS = [
    ...COINS.flatMap((coin) => [
        `/${coin}/api/network`,
        `/${coin}/api/blocks?limit=8`,
        `/${coin}/api/actions?limit=1`,
        `/${coin}/api/sends?limit=8`,
        `/${coin}/api/mints?limit=8`,
        `/${coin}/api/issues?limit=8`,
    ]),
    '/TBTC/api/token/XCHAIN',
];

function bodyFor(url, rowCount = 2) {
    if (url.endsWith('/api/network')) {
        return { totals: { tokens: 3 } };
    }
    if (url.includes('/api/actions?')) {
        return { total: 10, data: Array.from({ length: rowCount }, (_, id) => ({ id })) };
    }
    if (url.includes('/api/token/')) {
        return { market: { price: '1', floor: '0.5' } };
    }
    return { data: Array.from({ length: rowCount }, (_, id) => ({ id })) };
}

async function run(rowCount = 2, respond = (url) => ({ body: bodyFor(url, rowCount) })) {
    const counter = createFetchCounter(respond);
    const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });
    const result = await loadHome(client, 'testnet');
    return { counter, result };
}

describe('loadHome', () => {
    it('performs the exact 19-read testnet plan', async () => {
        const { counter, result } = await run();

        expect(counter.count()).toBe(19);
        expect(counter.urls()).toEqual(EXPECTED_URLS);
        expect(result.chains.map(({ coin }) => coin)).toEqual(COINS);
        expect(result.chains[0]).toMatchObject({
            coin: 'TBTC',
            ok: true,
            actionsTotal: 10,
        });
        expect(result.chains[0].blocks).toHaveLength(2);
        expect(result.chains[0].latest).toHaveLength(6);
        expect(result.xchain).toMatchObject({ ok: true });
    });

    it('keeps the request plan constant for two or eight list rows', async () => {
        const small = await run(2);
        const large = await run(8);

        expect(small.counter.urls()).toEqual(EXPECTED_URLS);
        expect(large.counter.urls()).toEqual(EXPECTED_URLS);
        expect(checkPageLoad({
            page: 'Home',
            expected: 19,
            small: small.counter.urls(),
            large: large.counter.urls(),
        })).toEqual([]);
    });

    it('isolates a twice-failed TDOGE blocks read', async () => {
        const { counter, result } = await run(2, (url) => (
            url === '/TDOGE/api/blocks?limit=8'
                ? { status: 500, body: { error: 'failed' } }
                : { body: bodyFor(url) }
        ));

        expect(counter.urls().filter((url) => url === '/TDOGE/api/blocks?limit=8')).toHaveLength(2);
        expect(result.chains.map(({ coin, ok }) => ({ coin, ok }))).toEqual([
            { coin: 'TBTC', ok: true },
            { coin: 'TDOGE', ok: false },
            { coin: 'TLTC', ok: true },
        ]);
        expect(result.chains[1].error).toMatchObject({ status: 500 });
    });

    it('returns a failed xchain result for a 404 without throwing', async () => {
        const { result } = await run(2, (url) => (
            url === '/TBTC/api/token/XCHAIN'
                ? { status: 404, body: { error: 'missing' } }
                : { body: bodyFor(url) }
        ));

        expect(result.xchain.ok).toBe(false);
        expect(result.xchain.error).toMatchObject({ status: 404 });
        expect(result.chains.every(({ ok }) => ok)).toBe(true);
    });

    it('feeds action totals into statCards', async () => {
        const totals = { TBTC: 11, TDOGE: 22, TLTC: 33 };
        const { result } = await run(2, (url) => {
            const coin = COINS.find((candidate) => url.startsWith(`/${candidate}/`));
            return {
                body: url.includes('/api/actions?')
                    ? { total: totals[coin], data: [] }
                    : bodyFor(url),
            };
        });

        expect(statCards(result).find(({ label }) => label === 'Actions')?.value).toBe(66);
    });

    it('rejects a network outside NETWORK_COINS', async () => {
        const counter = createFetchCounter(() => ({ body: {} }));
        const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });

        await expect(loadHome(client, 'devnet')).rejects.toBeInstanceOf(RangeError);
        expect(counter.count()).toBe(0);
    });
});
