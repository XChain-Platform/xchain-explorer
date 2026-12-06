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
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { App } from '../../../src/App.jsx';
import { createApiClient } from '../../../src/api/client.js';
import { orderStatsBody } from '../../fixtures/orderStats.js';
import { createFetchCounter } from '../../helpers/fetchCounter.js';

const CONFIG = Object.freeze({
    defaultNetwork: 'testnet',
    legacyBase: 'https://legacy.example',
    theme: {},
});
const TESTNET_COINS = ['TBTC', 'TDOGE', 'TLTC'];
const CARD_TITLES = [
    'Orders per week',
    'Orders by state',
    'Orders per day',
    'How matches settled',
    'Orders by chain',
];

function orderRows(count) {
    return Array.from({ length: count }, (_, index) => ({
        action_index: String(10_000 + index),
        block_index: String(20_000 + index),
        timestamp: 1_796_558_400 - index,
        source: `source-${index}`,
        give_tick: 'XCHAIN',
        give_coin: 'BTC',
        give_amount: String(index + 1),
        give_ownership: 0,
        get_tick: null,
        get_coin: 'BTC',
        get_amount: String(index + 2),
        get_ownership: 0,
    }));
}

function coinFrom(url, suffix) {
    const match = url.match(new RegExp(`^/(${TESTNET_COINS.join('|')})${suffix}`));
    return match?.[1] ?? null;
}

function nullStatsBody(coin) {
    const body = orderStatsBody(coin);
    return {
        ...body,
        counting: ['weekly', 'daily', 'by_state', 'matches', 'by_chain', 'total'],
        orders: {
            ...body.orders,
            total: null,
            first_time: null,
            last_time: null,
            by_state: null,
            invalid_reasons: null,
            weekly: null,
            daily: null,
        },
        matches: null,
    };
}

function pageClient({
    listRows = 10,
    statsOrders = 3,
    failedStats = [],
    pendingStats = false,
    statsBody = (coin) => orderStatsBody(coin, { orders: statsOrders, recent: 1 }),
} = {}) {
    const counter = createFetchCounter(async (url) => {
        const statsCoin = coinFrom(url, '/api/stats/orders$');
        if (statsCoin) {
            if (pendingStats) return new Promise(() => {});
            if (failedStats.includes(statsCoin)) return { status: 404, body: {} };
            return { body: statsBody(statsCoin) };
        }

        const listCoin = coinFrom(url, '/api/orders\\?limit=10$');
        if (listCoin) return { body: { data: orderRows(listRows), total: listRows } };
        throw new Error(`Unexpected URL: ${url}`);
    });
    const apiClient = createApiClient({ fetch: counter.fetch, sleep: async () => {} });
    const client = {
        ...apiClient,
        read(resource, variables, options) {
            if (resource !== 'orderStats') return apiClient.read(resource, variables, options);
            return counter.fetch(`/${variables.COIN}/api/stats/orders`).then(async (response) => {
                const body = await response.json();
                if (!response.ok) throw new Error(`Stats unavailable for ${variables.COIN}`);
                return body;
            });
        },
    };
    return { client, counter };
}

function renderOrders(path, options) {
    window.history.replaceState(null, '', path);
    const setup = pageClient(options);
    render(<App config={CONFIG} client={setup.client} />);
    return setup;
}

function shownCardTitles() {
    return screen.getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent)
        .filter((title) => CARD_TITLES.includes(title));
}

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('orders landing page', () => {
    it('renders the network cards in the picked order above the unchanged list', async () => {
        renderOrders('/testnet/orders');

        const table = await screen.findByRole('table');
        expect(await screen.findByText('9 orders, newest first, every chain')).toBeTruthy();
        expect(shownCardTitles()).toEqual(CARD_TITLES);
        const donut = screen.getByRole('img', { name: 'Orders by state' });
        expect(within(donut).getByText('9')).toBeTruthy();
        const listTitle = screen.getByRole('heading', { level: 2, name: 'All orders' });
        expect(listTitle.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING)
            .not.toBe(0);
        expect(screen.queryByText(/needs new endpoint/i)).toBeNull();
    });

    it('renders the chain view without the by-chain card or network suffix', async () => {
        renderOrders('/TBTC/orders');

        await screen.findByRole('table');
        expect(await screen.findByText('3 orders, newest first')).toBeTruthy();
        expect(shownCardTitles()).toEqual(CARD_TITLES.slice(0, -1));
        expect(screen.queryByRole('heading', { name: 'Orders by chain' })).toBeNull();
    });

    it('names a failed stats chain and still renders the order table', async () => {
        renderOrders('/testnet/orders', { failedStats: ['TLTC'] });

        expect(await screen.findByText(
            'Order stats for Litecoin are unavailable right now.',
        )).toBeTruthy();
        expect(screen.getByText('Newest first, every chain')).toBeTruthy();
        expect(screen.getByRole('table')).toBeTruthy();
    });

    it('omits the count while stats are loading or the total is null', async () => {
        renderOrders('/testnet/orders', { pendingStats: true });
        await screen.findByRole('table');
        expect(screen.getByText('Newest first, every chain')).toBeTruthy();

        cleanup();
        renderOrders('/TBTC/orders', {
            statsBody: (coin) => ({
                ...orderStatsBody(coin),
                orders: { ...orderStatsBody(coin).orders, total: null },
            }),
        });
        await screen.findByRole('table');
        expect(screen.getByText('Newest first')).toBeTruthy();
    });

    it('renders every null or counting section as still counting', async () => {
        renderOrders('/testnet/orders', { statsBody: nullStatsBody });

        await screen.findByRole('table');
        expect(screen.getAllByText('Still counting')).toHaveLength(5);
        expect(screen.queryByText(/^0$/)).toBeNull();
        expect(shownCardTitles()).toEqual(CARD_TITLES);
    });

    it('keeps a numeric total when only the by-chain section is counting', async () => {
        renderOrders('/testnet/orders', {
            statsBody: (coin) => ({
                ...orderStatsBody(coin, { orders: 3, recent: 1 }),
                counting: ['by_chain'],
            }),
        });

        await screen.findByRole('table');
        expect(screen.getByText('9 orders, newest first, every chain')).toBeTruthy();
        const byChainHeading = screen.getByRole('heading', { name: 'Orders by chain' });
        expect(within(byChainHeading.closest('section')).getByText('Still counting')).toBeTruthy();
        expect(screen.getAllByText('Still counting')).toHaveLength(1);
    });

    it('shows counting cards when the stats endpoint key is unavailable', async () => {
        window.history.replaceState(null, '', '/TBTC/orders');
        const counter = createFetchCounter((url) => {
            if (coinFrom(url, '/api/orders\\?limit=10$')) {
                return { body: { data: orderRows(10), total: 10 } };
            }
            throw new Error(`Unexpected URL: ${url}`);
        });
        const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });
        render(<App config={CONFIG} client={client} />);

        expect(await screen.findByText(
            'Order stats for Bitcoin are unavailable right now.',
        )).toBeTruthy();
        expect(screen.getAllByText('Still counting')).toHaveLength(4);
        expect(screen.getByRole('table')).toBeTruthy();
    });
});

describe('orders landing request budget', () => {
    it.each([
        ['/testnet/orders', 3, 6],
        ['/TBTC/orders', 1, 2],
    ])('%s stays constant across list and stats fixture sizes', async (path, statsReads, totalReads) => {
        const runs = [];
        for (const [listRows, statsOrders] of [[10, 3], [50, 50]]) {
            cleanup();
            const { counter } = renderOrders(path, { listRows, statsOrders });
            await screen.findByRole('table');
            await waitFor(() => expect(counter.count()).toBe(totalReads));
            const urls = counter.urls();
            const statsUrls = urls.filter((url) => url.includes('/api/stats/orders'));
            const listUrls = urls.filter((url) => !url.includes('/api/stats/orders'));

            expect(counter.repeats()).toEqual([]);
            expect(statsUrls).toHaveLength(statsReads);
            expect(listUrls).toHaveLength(totalReads - statsReads);
            expect(listUrls.every((url) => /^\/(?:TBTC|TDOGE|TLTC)\/api\/orders\?limit=10$/.test(url)))
                .toBe(true);
            runs.push(urls);
        }

        expect(runs[0]).toEqual(runs[1]);
    });
});
