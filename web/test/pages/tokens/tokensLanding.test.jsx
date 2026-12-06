// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    cleanup, render, screen, waitFor, within,
} from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { App } from '../../../src/App.jsx';
import { createApiClient, createClient } from '../../../src/api/client.js';
import { loadTokenStats } from '../../../src/pages/tokens/loadTokenStats.js';
import {
    TokensBody,
    tokensLanding,
} from '../../../src/pages/tokens/tokensLanding.jsx';
import { tokenStatsBody } from '../../fixtures/tokenStats.js';
import { createFetchCounter } from '../../helpers/fetchCounter.js';

const COINS = ['TBTC', 'TDOGE', 'TLTC'];
const TOTALS = Object.freeze({ TBTC: 33, TDOGE: 59, TLTC: 9 });
const CONFIG = Object.freeze({
    defaultNetwork: 'testnet',
    legacyBase: 'https://legacy.example',
    theme: {},
});
const STATS_PATH = /^\/(TBTC|TDOGE|TLTC)\/api\/stats\/tokens$/;
const LIST_PATH = /^\/(TBTC|TDOGE|TLTC)\/api\/tokens\?/;

function statsBody(coin, rows) {
    return { ...tokenStatsBody(coin, rows), tokens_total: TOTALS[coin] };
}

function tokenListBody(coin, rows) {
    return {
        data: Array.from({ length: rows }, (_, index) => ({
            action_index: `${coin}-${index + 1}`,
            block_index: String(200_000 - index),
            timestamp: String(1_764_900_000 - index),
            tick: `${coin}.TOKEN.${index + 1}`,
            supply: String(1_000 + index),
            max_supply: String(2_000 + index),
            max_mint: '10',
            lock_description: false,
            lock_quantity: false,
            lock_mint: false,
        })),
        total: rows,
    };
}

function fixtureClient(listRows, statsRows) {
    const counter = createFetchCounter((url) => {
        const statsMatch = url.match(STATS_PATH);
        if (statsMatch) return { body: statsBody(statsMatch[1], statsRows) };
        const listMatch = url.match(LIST_PATH);
        if (listMatch) return { body: tokenListBody(listMatch[1], listRows) };
        throw new Error(`Unexpected URL: ${url}`);
    });
    const base = createApiClient({ fetch: counter.fetch, sleep: async () => {} });
    const client = {
        ...base,
        url(name, params, query) {
            if (name === 'tokenStats') return `/${params.COIN}/api/stats/tokens`;
            return base.url(name, params, query);
        },
        async read(name, params, options) {
            if (name !== 'tokenStats') return base.read(name, params, options);
            const response = await counter.fetch(client.url(name, params));
            return response.json();
        },
    };
    return { client, counter };
}

async function renderPage(path, listRows = 10, statsRows = 3) {
    cleanup();
    window.localStorage.clear();
    window.history.replaceState(null, '', path);
    const fixture = fixtureClient(listRows, statsRows);
    render(<App config={CONFIG} client={fixture.client} />);
    await screen.findByRole('heading', { level: 2, name: 'Most held tokens' });
    await screen.findByRole('heading', { level: 2, name: 'All tokens' });
    await waitFor(() => expect(fixture.counter.count()).toBe(path.startsWith('/testnet') ? 6 : 4));
    return fixture.counter;
}

function expectBefore(left, right) {
    expect(left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
}

afterEach(() => {
    cleanup();
    window.localStorage.clear();
});

describe('tokens landing page', () => {
    it.each([
        ['/testnet/tokens', 'All chains', '101 tokens, newest first, every chain merged; the chain filter above narrows it'],
        ['/TBTC/tokens', 'Bitcoin', '33 tokens, newest first'],
    ])('renders %s in the selected mockup order', async (path, currentLabel, subline) => {
        await renderPage(path);

        const pills = screen.getByRole('navigation', { name: 'Chain filter' });
        expect(within(pills).getByRole('link', { name: /All chains/ }).textContent).toContain('101');
        expect(within(pills).getByRole('link', { name: /Bitcoin/ }).textContent).toContain('33');
        expect(within(pills).getByRole('link', { name: /Litecoin/ }).textContent).toContain('9');
        expect(within(pills).getByRole('link', { name: /Dogecoin/ }).textContent).toContain('59');
        expect(within(pills).getByRole('link', { name: new RegExp(currentLabel) })
            .getAttribute('aria-current')).toBe('page');

        const board = screen.getByRole('heading', { level: 2, name: 'Most held tokens' });
        const previews = ['New', 'Trending', 'Most dispensed', 'Largest supply']
            .map((name) => screen.getByRole('heading', { level: 3, name }));
        const listHeading = screen.getByRole('heading', { level: 2, name: 'All tokens' });
        const orderedSections = [
            screen.getByRole('heading', { level: 1, name: 'Tokens' }),
            pills,
            board,
            ...previews,
            listHeading,
            screen.getAllByRole('table').at(-1),
        ];
        orderedSections.slice(0, -1).forEach((section, index) => {
            expectBefore(section, orderedSections[index + 1]);
        });
        expect(screen.getByRole('tab', { name: 'Most held' }).getAttribute('aria-selected'))
            .toBe('true');
        expect(screen.getByText(subline)).toBeTruthy();
    });

    it('drops the count while loading, after a failure, or with a null count', () => {
        const network = { coin: null, coins: COINS };
        const chain = { coin: 'TBTC', coins: ['TBTC'] };

        expect(tokensLanding.listSub({ ...network, data: null })).toBe(
            'Newest first, every chain merged; the chain filter above narrows it',
        );
        expect(tokensLanding.listSub({
            ...network,
            data: { counts: TOTALS, failed: ['TLTC'] },
        })).toBe('Newest first, every chain merged; the chain filter above narrows it');
        expect(tokensLanding.listSub({
            ...chain,
            data: { counts: { TBTC: null }, failed: [] },
        })).toBe('Newest first');
    });

    it.each(['/testnet/tokens', '/TBTC/tokens'])(
        'keeps the %s read plan fixed across fixture sizes',
        async (path) => {
            const small = await renderPage(path, 10, 3);
            const smallUrls = small.urls();
            const large = await renderPage(path, 50, 10);
            const largeUrls = large.urls();

            expect(small.count()).toBe(large.count());
            expect(small.repeats()).toEqual([]);
            expect(large.repeats()).toEqual([]);
            for (const urls of [smallUrls, largeUrls]) {
                expect(urls.filter((url) => STATS_PATH.test(url))).toHaveLength(3);
                expect(urls.filter((url) => !STATS_PATH.test(url)).every(
                    (url) => LIST_PATH.test(url),
                )).toBe(true);
            }
        },
    );

    it('passes null counting sections through and renders a status for every board', async () => {
        const counting = [
            'top_by_holders',
            'newest',
            'top_by_activity',
            'top_by_dispenses',
            'top_by_supply',
        ];
        const bodies = new Map(COINS.map((coin) => [coin, {
            ...statsBody(coin, 0),
            counting,
            top_by_holders: null,
            newest: null,
            top_by_activity: null,
            top_by_dispenses: null,
            top_by_supply: null,
        }]));
        const data = await loadTokenStats({
            network: 'testnet',
            coins: COINS,
            readOne: (coin) => bodies.get(coin),
        });

        expect(data.counting).toEqual(counting);
        expect(Object.values(data.boards)).toEqual([null, null, null, null, null]);
        render(<TokensBody data={data} error={null} />);
        expect(screen.getAllByText('Still counting')).toHaveLength(5);
        expect(screen.queryByText('No tokens yet.')).toBeNull();
        expect(screen.queryByText('0')).toBeNull();
        expect(screen.queryByText('–')).toBeNull();
    });

    it('keeps healthy leaderboard rows when one section is still counting', async () => {
        const bodies = new Map(COINS.map((coin) => [coin, {
            ...statsBody(coin, 3),
            counting: ['newest'],
            newest: null,
        }]));
        const data = await loadTokenStats({
            network: 'testnet',
            coins: COINS,
            readOne: (coin) => bodies.get(coin),
        });

        render(<TokensBody data={data} error={null} />);
        expect(screen.getByRole('link', { name: 'TBTC.held.1' })).toBeTruthy();
        expect(screen.getAllByText('Still counting')).toHaveLength(1);
        expect(screen.queryByText('Loading')).toBeNull();
    });

    it('shows counting states without a fetch when the endpoint key is unavailable', async () => {
        const counter = createFetchCounter(() => {
            throw new Error('No request expected');
        });
        const client = createClient({
            templates: {},
            isCoin: () => true,
            fetch: counter.fetch,
            sleep: async () => {},
            now: () => Date.now(),
        });
        const data = await tokensLanding.load({ client, network: 'testnet', coins: COINS });

        expect(counter.count()).toBe(0);
        render(<TokensBody data={data} error={null} />);
        expect(screen.getAllByText('Still counting')).toHaveLength(5);
    });

    it('fetches token stats when the endpoint key is published', async () => {
        const counter = createFetchCounter((url) => {
            const match = url.match(STATS_PATH);
            if (!match) throw new Error(`Unexpected URL: ${url}`);
            return { body: statsBody(match[1], 3) };
        });
        const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });

        await tokensLanding.load({ client, network: 'testnet', coins: COINS });

        expect(counter.urls()).toEqual(COINS.map((coin) => `/${coin}/api/stats/tokens`));
    });

    it('shows counting states instead of partial figures when one chain fails', async () => {
        const data = await loadTokenStats({
            network: 'testnet',
            coins: COINS,
            readOne: (coin) => (
                coin === 'TLTC'
                    ? Promise.reject(new Error('unavailable'))
                    : statsBody(coin, 3)
            ),
        });

        render(<TokensBody data={data} error={null} />);
        expect(screen.getAllByText('Still counting')).toHaveLength(5);
        expect(screen.queryByText('No tokens yet.')).toBeNull();
    });
});
