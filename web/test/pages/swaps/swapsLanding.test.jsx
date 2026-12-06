// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ loadSwapsLanding: vi.fn() }));

vi.mock('../../../src/pages/swaps/swapsLandingData.js', async (importActual) => ({
    ...await importActual(),
    loadSwapsLanding: mocks.loadSwapsLanding,
}));

import { App } from '../../../src/App.jsx';
import { createApiClient } from '../../../src/api/client.js';
import { mergeSwapStats } from '../../../src/pages/swaps/swapsLandingData.js';
import { MOCKUP_STATS, swapStatsBody } from '../../fixtures/swapStats.js';
import { createFetchCounter } from '../../helpers/fetchCounter.js';

const COINS = Object.freeze(['TBTC', 'TLTC', 'TDOGE']);
const CONFIG = Object.freeze({
    defaultNetwork: 'testnet',
    legacyBase: 'https://legacy.example',
    theme: {},
});

function listBody(coin, size) {
    const base = coin.replace(/^T/, '');
    return {
        data: Array.from({ length: size }, (_, index) => ({
            block_index: String(68_100_000 - index),
            timestamp: 1_796_500_000 - index,
            source: `${coin.toLowerCase()}-source-${index}`,
            give_coin: base,
            give_tick: `${base}GIVE`,
            give_amount: '1',
            get_coin: base,
            get_tick: `${base}GET`,
            get_amount: '2',
        })),
        total: size,
    };
}

function coinFrom(url) {
    return COINS.find((coin) => url.startsWith(`/${coin}/`));
}

function pageClient({
    listSize = 10,
    statsBodies = MOCKUP_STATS,
    failedCoins = [],
    missingStatsEndpoint = false,
} = {}) {
    const counter = createFetchCounter((url) => {
        const coin = coinFrom(url);
        if (!coin) throw new Error(`Unexpected URL: ${url}`);
        if (url.endsWith('/api/stats/swaps')) {
            if (failedCoins.includes(coin)) {
                return { status: 503, body: { error: `${coin} unavailable` } };
            }
            return { body: statsBodies[coin] };
        }
        if (url.includes('/api/swaps')) return { body: listBody(coin, listSize) };
        throw new Error(`Unexpected URL: ${url}`);
    });
    const apiClient = createApiClient({ fetch: counter.fetch, sleep: async () => {} });
    const client = {
        ...apiClient,
        async read(resource, params, options) {
            if (resource !== 'swapStats') return apiClient.read(resource, params, options);
            if (missingStatsEndpoint) throw new RangeError('Unknown endpoint: swapStats');
            const response = await counter.fetch(`/${params.COIN}/api/stats/swaps`);
            if (!response.ok) throw new Error(`${params.COIN} unavailable`);
            return response.json();
        },
    };
    return { client, counter };
}

async function renderedPage(path, options) {
    cleanup();
    window.localStorage.clear();
    window.history.replaceState(null, '', path);
    const page = pageClient(options);
    render(<App config={CONFIG} client={page.client} />);
    await screen.findByRole('columnheader', { name: 'Block' });
    return page;
}

function expectBefore(left, right) {
    expect(left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
}

beforeEach(() => {
    mocks.loadSwapsLanding.mockImplementation(async ({ client, coins }) => {
        const chains = await Promise.all(coins.map(async (coin) => {
            try {
                const stats = await client.read('swapStats', { COIN: coin });
                return { coin, stats, error: null };
            } catch (error) {
                return { coin, stats: null, error };
            }
        }));
        return { chains, merged: mergeSwapStats(chains) };
    });
});

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe('swaps landing page', () => {
    it('preserves null sections and uses counting data when the endpoint key is absent', async () => {
        const actual = await vi.importActual('../../../src/pages/swaps/swapsLandingData.js');
        const nullBody = {
            swaps: null,
            next_expiry: null,
            matches: null,
            top_pairs: null,
            counting: ['swaps', 'matches', 'top_pairs'],
        };
        const loaded = await actual.loadSwapsLanding({
            client: { read: vi.fn(() => nullBody) },
            coins: ['TDOGE'],
        });
        expect(loaded.chains[0].stats).toBe(nullBody);
        expect(loaded.merged).toMatchObject({
            total: null,
            live: null,
            matches_total: null,
            top_pairs: null,
            counting: ['swaps', 'matches', 'top_pairs'],
        });

        const missing = await actual.loadSwapsLanding({
            client: { read: vi.fn(() => { throw new RangeError('Unknown endpoint: swapStats'); }) },
            coins: ['TDOGE'],
        });
        expect(missing.merged.counting).toEqual(['swaps', 'matches', 'top_pairs']);
        expect(missing.chains[0].error).toBeInstanceOf(RangeError);
    });

    it('renders network totals, chain counts, cards, and table in mockup order', async () => {
        await renderedPage('/testnet/swaps');

        const strip = screen.getByRole('group', { name: 'Swap totals' });
        expect(within(strip).getByText('16')).toBeTruthy();
        expect(within(strip).getByText('0')).toBeTruthy();
        expect(within(strip).getByText('5')).toBeTruthy();
        expect(within(strip).getByText('swaps')).toBeTruthy();
        expect(within(strip).getByText('open now')).toBeTruthy();
        expect(within(strip).getByText('matches')).toBeTruthy();

        const bitcoin = within(strip).getByText('Bitcoin');
        const litecoin = within(strip).getByText('Litecoin');
        const dogecoin = within(strip).getByText('Dogecoin');
        expectBefore(bitcoin, litecoin);
        expectBefore(litecoin, dogecoin);
        expect(bitcoin.parentElement.textContent).toContain('Bitcoin1');
        expect(litecoin.parentElement.textContent).toContain('Litecoin1');
        expect(dogecoin.parentElement.textContent).toContain('Dogecoin14');

        const state = screen.getByRole('heading', { level: 3, name: 'Swaps by state' });
        const latest = screen.getByRole('heading', { level: 3, name: 'Latest match' });
        const pairs = screen.getByRole('heading', { level: 3, name: 'Most swapped pairs' });
        const tableTitle = screen.getByRole('heading', { level: 2, name: 'All swaps' });
        expectBefore(state, latest);
        expectBefore(latest, pairs);
        expectBefore(pairs, tableTitle);
        expectBefore(tableTitle, screen.getByRole('columnheader', { name: 'Block' }));
        expect(screen.getByText('16 swaps, newest first, every chain')).toBeTruthy();
        expect(screen.queryByText(/needs new endpoint/i)).toBeNull();
        expect(screen.queryByText(/data sources/i)).toBeNull();
    });

    it('renders one chain without chain entries and uses the chain sub-line', async () => {
        await renderedPage('/TDOGE/swaps');

        const strip = screen.getByRole('group', { name: 'Swap totals' });
        expect(within(strip).getByText('14')).toBeTruthy();
        expect(within(strip).queryByText('Bitcoin')).toBeNull();
        expect(within(strip).queryByText('Litecoin')).toBeNull();
        expect(within(strip).queryByText('Dogecoin')).toBeNull();
        expect(screen.getByText('14 swaps, newest first')).toBeTruthy();
    });

    it('keeps successful figures and drops the count when Litecoin fails', async () => {
        await renderedPage('/testnet/swaps', { failedCoins: ['TLTC'] });

        expect(screen.getByText('Litecoin did not answer.')).toBeTruthy();
        expect(screen.getByRole('heading', { level: 3, name: 'Swaps by state' })).toBeTruthy();
        expect(screen.getByText('Newest first, every chain')).toBeTruthy();
        expect(screen.queryByText('15 swaps, newest first, every chain')).toBeNull();
    });

    it('shows an unavailable line and keeps the table when every stats read fails', async () => {
        await renderedPage('/testnet/swaps', { failedCoins: COINS });

        const unavailable = screen.getByText('Swap figures are unavailable right now.');
        const tableTitle = screen.getByRole('heading', { level: 2, name: 'All swaps' });
        expectBefore(unavailable, tableTitle);
        expect(screen.getByText('Newest first, every chain')).toBeTruthy();
        expect(screen.getByRole('columnheader', { name: 'Block' })).toBeTruthy();
    });

    it('uses the count-free sub-line while landing data is loading', async () => {
        let finish;
        mocks.loadSwapsLanding.mockImplementationOnce(() => new Promise((resolve) => {
            finish = resolve;
        }));
        const page = pageClient();
        window.localStorage.clear();
        window.history.replaceState(null, '', '/testnet/swaps');
        render(<App config={CONFIG} client={page.client} />);

        expect(await screen.findByText('Newest first, every chain')).toBeTruthy();
        expect(screen.getAllByText('Loading').length).toBeGreaterThanOrEqual(4);
        finish({
            chains: COINS.map((coin) => ({ coin, stats: MOCKUP_STATS[coin], error: null })),
            merged: mergeSwapStats(COINS.map((coin) => ({
                coin,
                stats: MOCKUP_STATS[coin],
                error: null,
            }))),
        });
        await screen.findByText('16 swaps, newest first, every chain');
    });

    it('renders every null counting section as Still counting', async () => {
        const statsBodies = Object.fromEntries(COINS.map((coin) => [coin, {
            coin,
            now: 1_796_500_000,
            swaps: null,
            next_expiry: null,
            matches: null,
            top_pairs: null,
            counting: ['swaps', 'matches', 'top_pairs'],
        }]));
        await renderedPage('/testnet/swaps', { statsBodies });

        for (const title of ['Swaps by state', 'Latest match', 'Most swapped pairs']) {
            const heading = screen.getByRole('heading', { level: 3, name: title });
            expect(within(heading.closest('section')).getByText('Still counting')).toBeTruthy();
        }
        expect(screen.queryByText('Swap figures are unavailable right now.')).toBeNull();
        expect(screen.getByText('Newest first, every chain')).toBeTruthy();
    });

    it('renders counting sections when the stats endpoint key is missing', async () => {
        const actual = await vi.importActual('../../../src/pages/swaps/swapsLandingData.js');
        mocks.loadSwapsLanding.mockImplementationOnce(actual.loadSwapsLanding);

        await renderedPage('/TDOGE/swaps', { missingStatsEndpoint: true });

        for (const title of ['Swaps by state', 'Latest match', 'Most swapped pairs']) {
            const heading = screen.getByRole('heading', { level: 3, name: title });
            expect(within(heading.closest('section')).getByText('Still counting')).toBeTruthy();
        }
        expect(screen.queryByText('Swap figures are unavailable right now.')).toBeNull();
        expect(screen.getByText('Newest first')).toBeTruthy();
    });
});

describe('swaps landing request budget', () => {
    it.each([
        ['/testnet/swaps', 3, 6],
        ['/TDOGE/swaps', 1, 2],
    ])('keeps %s reads fixed across list and pair fixture sizes', async (path, statsReads, total) => {
        const reads = [];
        for (const listSize of [10, 50]) {
            for (const pairs of [1, 5]) {
                const statsBodies = Object.fromEntries(COINS.map((coin) => [
                    coin,
                    swapStatsBody(coin, { pairs }),
                ]));
                const { counter } = await renderedPage(path, { listSize, statsBodies });
                await waitFor(() => expect(counter.count()).toBe(total));
                expect(counter.repeats()).toEqual([]);
                const urls = counter.urls();
                expect(urls.filter((url) => url.endsWith('/api/stats/swaps'))).toHaveLength(statsReads);
                expect(urls.filter((url) => !url.endsWith('/api/stats/swaps')).every((url) => (
                    url.includes('/api/swaps')
                ))).toBe(true);
                reads.push(urls.length);
            }
        }
        expect(new Set(reads)).toEqual(new Set([total]));
    });
});
