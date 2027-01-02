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

import { afterEach, describe, expect, it } from 'vitest';

import { createApiClient } from '../../src/api/client.js';
import { loadHome } from '../../src/pages/home/loadHome.js';
import { statCards } from '../../src/pages/home/statCards.js';
import { createFetchCounter } from '../helpers/fetchCounter.js';
import { checkPageLoad } from '../helpers/loadCheck.js';

const COINS = ['TBTC', 'TDOGE', 'TLTC'];
const EXPECTED_URLS = [
    ...COINS.map((coin) => `/${coin}/api/home?limit=10&view=summary`),
    '/TBTC/api/token/XCHAIN',
    '/TBTC/api/price_snapshots?limit=100',
    ...COINS.map((coin) => `/${coin}/api/pending?view=summary`),
];

function bodyFor(url, rowCount = 2) {
    if (url.includes('/api/home?')) {
        return {
            network: { totals: { tokens: 3 } },
            actionsTotal: 10,
            blocks: {
                total: rowCount,
                data: Array.from({ length: rowCount }, (_, id) => ({ id })),
            },
            history: {
                total: rowCount,
                data: Array.from({ length: rowCount }, (_, action_index) => ({
                    action: 'SEND',
                    action_index,
                    details: {
                        destination: `destination-${action_index}`,
                        source: `sender-${action_index}`,
                        tick: 'XCHAIN',
                    },
                })),
            },
        };
    }
    if (url.endsWith('/api/network')) {
        return { totals: { tokens: 3 } };
    }
    if (url.includes('/api/actions?')) {
        return {
            total: 10,
            data: Array.from({ length: rowCount }, (_, action_index) => ({
                action_index,
                source: `sender-${action_index}`,
            })),
        };
    }
    if (url.includes('/api/history?')) {
        return {
            data: Array.from({ length: rowCount }, (_, action_index) => ({
                action: 'SEND',
                action_index,
                details: { destination: `destination-${action_index}`, tick: 'XCHAIN' },
            })),
        };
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

afterEach(() => localStorage.clear());

describe('loadHome', () => {
    it('performs the exact eight-read testnet plan', async () => {
        const { counter, result } = await run();

        expect(counter.count()).toBe(8);
        expect(counter.urls()).toEqual(EXPECTED_URLS);
        expect(result.chains.map(({ coin }) => coin)).toEqual(COINS);
        expect(result.chains[0]).toMatchObject({
            coin: 'TBTC',
            ok: true,
            actionsTotal: 10,
        });
        expect(result.chains[0].blocks).toHaveLength(2);
        expect(result.chains[0].latest).toEqual([
            expect.objectContaining({ source: 'sender-0', destination: 'destination-0' }),
            expect.objectContaining({ source: 'sender-1', destination: 'destination-1' }),
        ]);
        expect(result.xchain).toMatchObject({ ok: true });
    });

    it('keeps the request plan constant for 10 or 100 list rows', async () => {
        localStorage.setItem('xchain-explorer.pref.rows', '10');
        const small = await run(10);
        localStorage.setItem('xchain-explorer.pref.rows', '100');
        const large = await run(100);

        expect(small.counter.urls()).toEqual(EXPECTED_URLS);
        expect(large.counter.urls().filter((url) => url.includes('?')))
            .toEqual(EXPECTED_URLS.filter((url) => url.includes('?'))
                .map((url) => url.includes('/api/home?') ? url.replace('limit=10', 'limit=100') : url));
        expect(checkPageLoad({
            page: 'Home',
            expected: 8,
            small: small.counter.urls(),
            large: large.counter.urls(),
        })).toEqual([]);
    });

    it('isolates a twice-failed TDOGE home read', async () => {
        const { counter, result } = await run(2, (url) => (
            url === '/TDOGE/api/home?limit=10&view=summary'
                ? { status: 500, body: { error: 'failed' } }
                : { body: bodyFor(url) }
        ));

        expect(counter.urls().filter((url) => url === '/TDOGE/api/home?limit=10&view=summary'))
            .toHaveLength(2);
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
                body: url.includes('/api/home?')
                    ? { ...bodyFor(url), actionsTotal: totals[coin] }
                    : bodyFor(url),
            };
        });

        expect(statCards(result).find(({ label }) => label === 'Actions')?.value).toBe(66);
    });

    it('falls back per coin to the four legacy reads on a 404', async () => {
        const { counter, result } = await run(2, (url) => (
            url === '/TDOGE/api/home?limit=10&view=summary'
                || url === '/TDOGE/api/home?limit=10'
                ? { status: 404, body: { error: 'missing' } }
                : { body: bodyFor(url) }
        ));

        expect(counter.urls().filter((url) => url.includes('/api/home?'))).toHaveLength(4);
        expect(counter.urls()).toContain('/TBTC/api/token/XCHAIN');
        expect(counter.urls().filter((url) => url.startsWith('/TDOGE/'))).toEqual([
            '/TDOGE/api/home?limit=10&view=summary',
            '/TDOGE/api/pending?view=summary',
            '/TDOGE/api/home?limit=10',
            '/TDOGE/api/network',
            '/TDOGE/api/blocks?limit=10',
            '/TDOGE/api/history?limit=10',
            '/TDOGE/api/actions?limit=10',
        ]);
        expect(result.chains.every(({ ok }) => ok)).toBe(true);
    });

    it('falls back to the aggregate route when an older server rejects view=summary', async () => {
        const { counter, result } = await run(2, (url) => (
            url === '/TDOGE/api/home?limit=10&view=summary'
                ? { status: 400, body: { error: 'unknown query' } }
                : { body: bodyFor(url) }
        ));

        expect(counter.urls().filter((url) => url.startsWith('/TDOGE/'))).toEqual([
            '/TDOGE/api/home?limit=10&view=summary',
            '/TDOGE/api/pending?view=summary',
            '/TDOGE/api/home?limit=10',
        ]);
        expect(result.chains.every(({ ok }) => ok)).toBe(true);
    });

    it('rejects a network outside NETWORK_COINS', async () => {
        const counter = createFetchCounter(() => ({ body: {} }));
        const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });

        await expect(loadHome(client, 'devnet')).rejects.toBeInstanceOf(RangeError);
        expect(counter.count()).toBe(0);
    });
});
