// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { App } from '../../../src/App.jsx';
import { createApiClient } from '../../../src/api/client.js';
import { stakesLanding } from '../../../src/pages/stakes/stakesLanding.jsx';
import {
    stakeListBody,
    stakingStatsBody,
    unstakeListBody,
} from '../../fixtures/stakingStats.js';
import { createFetchCounter } from '../../helpers/fetchCounter.js';

const COINS = ['TBTC', 'TDOGE', 'TLTC'];
const CONFIG = Object.freeze({
    defaultNetwork: 'testnet',
    legacyBase: 'https://legacy.example',
    theme: {},
});
const STATS_PATH = /^\/(TBTC|TDOGE|TLTC)\/api\/stats\/staking$/u;
const LIST_PATH = /^\/(TBTC|TDOGE|TLTC)\/api\/(stakes|unstakes)\?limit=(\d+)$/u;
const stylesheet = readFileSync('web/src/pages/stakes/stakesLanding.module.css', 'utf8');

function tableBody(coin, rows) {
    const data = Array.from({ length: rows }, (_, index) => ({
        block_index: String(200000 - index),
        timestamp: String(1800000000 - index),
        source: `${coin.toLowerCase()}-source-${index}`,
        signing_pubkey: `${coin.toLowerCase()}-key-${index}`,
        version: '1',
        amount: String(index + 1),
    }));
    return { data, next_before: null, total: rows, runtime: '0ms' };
}

function statsFor(coin, options) {
    if (options.counting) {
        return {
            stake_rows: null,
            valid: null,
            unstakes: null,
            series: null,
            counting: ['stake_rows', 'valid', 'unstakes', 'series'],
        };
    }
    return stakingStatsBody(coin, options.scale);
}

function answerFor(url, options) {
    const statsMatch = url.match(STATS_PATH);
    if (statsMatch) {
        const coin = statsMatch[1];
        if (coin === options.failedStats) return { status: 500, body: { error: 'unavailable' } };
        return { body: statsFor(coin, options) };
    }

    const listMatch = url.match(LIST_PATH);
    if (!listMatch) throw new Error(`Unexpected URL: ${url}`);
    const [, coin, list, limit] = listMatch;
    if (limit === '1') {
        const stats = stakingStatsBody(coin, options.scale);
        const total = list === 'stakes' ? stats.stake_rows.rows : stats.unstakes.rows;
        return { body: list === 'stakes'
            ? stakeListBody(coin, total)
            : unstakeListBody(coin, total) };
    }
    if (list !== 'stakes') throw new Error(`Unexpected table URL: ${url}`);
    return { body: tableBody(coin, options.tableRows) };
}

function pageHarness(path, overrides = {}) {
    const options = {
        tableRows: 10,
        scale: 1,
        failedStats: null,
        counting: false,
        ...overrides,
    };
    window.localStorage.clear();
    window.localStorage.setItem('xchain-explorer.pref.rows', String(options.tableRows));
    window.history.replaceState(null, '', path);

    const counter = createFetchCounter((url) => answerFor(url, options));
    const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });
    const endpointRead = client.read.bind(client);
    client.read = async (name, params, readOptions) => {
        if (name !== 'stakingStats') return endpointRead(name, params, readOptions);
        const response = await counter.fetch(`/${params.COIN}/api/stats/staking`);
        if (!response.ok) throw new Error(`Stats failed with status ${response.status}`);
        return response.json();
    };

    const view = render(<App config={CONFIG} client={client} />);
    return { ...view, counter };
}

async function ready(path, overrides) {
    const harness = pageHarness(path, overrides);
    await screen.findByRole('table');
    if (overrides?.counting) {
        await waitFor(() => expect(screen.getAllByText('Still counting')).toHaveLength(5));
    } else if (overrides?.failedStats) {
        await screen.findByText('Staking figures are unavailable right now.');
    } else {
        await waitFor(() => expect(screen.queryAllByText('Loading')).toHaveLength(0));
    }
    return harness;
}

function follows(left, right) {
    return (left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

afterEach(cleanup);

describe('stakes landing page', () => {
    it('renders the network sections in mockup order with fixture figures', async () => {
        await ready('/testnet/stakes');

        const title = screen.getByRole('heading', { level: 1, name: 'Stakes' });
        const tiles = screen.getByRole('region', { name: 'Stake statistics' });
        const chart = screen.getByRole('heading', {
            level: 3,
            name: 'Stakes and unstakes by month',
        });
        const latest = screen.getByRole('heading', { level: 3, name: 'Latest actions' });
        const allStakes = screen.getByRole('heading', { level: 2, name: 'All stakes' });
        const table = screen.getByRole('table');

        expect([tiles, chart, latest, allStakes, table].every((item, index, items) => (
            index === 0 ? follows(title, item) : follows(items[index - 1], item)
        ))).toBe(true);
        expect(within(tiles).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
            'Bitcoin19',
            'Dogecoin1',
            'Litecoin0',
        ]);
        expect(within(tiles).getByText('18')).toBeTruthy();
        expect(within(tiles).getByText('of 20 rows')).toBeTruthy();
        expect(within(tiles).getByText('13')).toBeTruthy();
        expect(within(tiles).getByText('sources')).toBeTruthy();
        expect(screen.getByText('Aug to Dec, UTC')).toBeTruthy();
        expect(screen.getByRole('heading', { name: /^Stake,/u })).toBeTruthy();
        expect(screen.getByRole('heading', { name: /^Unstake,/u })).toBeTruthy();
        expect(screen.getByText('20 stake actions on every chain, newest first')).toBeTruthy();
    });

    it('scopes the chain subtitle and keeps all by-chain tiles on TBTC', async () => {
        await ready('/TBTC/stakes');

        expect(screen.getByText('19 stake actions on Bitcoin, newest first')).toBeTruthy();
        expect(screen.getByText('Dogecoin')).toBeTruthy();
        expect(screen.getByText('Litecoin')).toBeTruthy();
        expect(screen.getByRole('table')).toBeTruthy();
    });

    it('renders the TLTC empty chart and latest-action lines', async () => {
        await ready('/TLTC/stakes');

        expect(screen.getByText('0 stake actions on Litecoin, newest first')).toBeTruthy();
        expect(screen.getByText('No stake or unstake actions yet')).toBeTruthy();
        expect(screen.getByText('No stake yet.')).toBeTruthy();
        expect(screen.getByText('No unstake yet.')).toBeTruthy();
        expect(screen.getByRole('table')).toBeTruthy();
    });

    it('keeps the table when the selected chain stats fail', async () => {
        await ready('/TBTC/stakes', { failedStats: 'TBTC' });

        expect(screen.getByText('Staking figures are unavailable right now.')).toBeTruthy();
        expect(screen.getByText('Every stake action on Bitcoin, newest first')).toBeTruthy();
        expect(screen.getByRole('table')).toBeTruthy();
        expect(screen.queryByRole('region', { name: 'Stake statistics' })).toBeNull();
    });

    it('uses the no-count subtitle while data is loading and when the count is null', async () => {
        let release;
        const pending = new Promise((resolve) => { release = resolve; });
        window.localStorage.clear();
        window.history.replaceState(null, '', '/testnet/stakes');
        const counter = createFetchCounter((url) => {
            if (url.match(STATS_PATH)) return pending;
            const match = url.match(LIST_PATH);
            if (match?.[2] === 'stakes') return { body: tableBody(match[1], 10) };
            throw new Error(`Unexpected URL: ${url}`);
        });
        const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });
        const endpointRead = client.read.bind(client);
        client.read = (name, params, options) => (name === 'stakingStats'
            ? counter.fetch(`/${params.COIN}/api/stats/staking`).then((response) => response.json())
            : endpointRead(name, params, options));

        render(<App config={CONFIG} client={client} />);
        expect(await screen.findByText(
            'Every stake action on every chain, newest first',
        )).toBeTruthy();
        release({ body: statsFor('TBTC', { counting: true, scale: 1 }) });
        await waitFor(() => expect(screen.getAllByText('Still counting')).toHaveLength(5));
        expect(screen.getByText('Every stake action on every chain, newest first')).toBeTruthy();
    });

    it('shows Still counting for every null section named by the stats body', async () => {
        await ready('/testnet/stakes', { counting: true });

        const labels = [
            'Stake actions by chain',
            'Valid stakes',
            'Distinct stakers',
            'Unstake actions',
        ];
        const tiles = labels.map((label) => screen.getByText(label).closest('section'));
        const chart = screen.getByRole('heading', {
            level: 3,
            name: 'Stakes and unstakes by month',
        }).closest('section');

        for (const section of [...tiles, chart]) {
            expect(within(section).getByText('Still counting')).toBeTruthy();
            expect(within(section).queryByText(/^(?:0|–)$/u)).toBeNull();
        }
        expect(screen.getAllByText('Still counting')).toHaveLength(5);
        expect(screen.queryByRole('region', { name: 'Staking figures still counting' })).toBeNull();
        expect(screen.queryByText('Staking figures are unavailable right now.')).toBeNull();
        expect(screen.getByRole('table')).toBeTruthy();
    });

    it('uses a two-to-one card row and stacks it below 900px with token gaps', () => {
        expect(stylesheet).toContain('grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);');
        expect(stylesheet).toContain('gap: var(--xc-space-4);');
        expect(stylesheet).toMatch(/@media \(max-width: 899px\)[\s\S]*minmax\(0, 1fr\)/u);
        expect(stylesheet).not.toMatch(/#[0-9a-f]{3,8}|rgba?\(/iu);
    });
});

describe('stakes landing request plan', () => {
    const plans = [
        {
            path: '/testnet/stakes',
            latest: [
                '/TBTC/api/stakes?limit=1',
                '/TDOGE/api/stakes?limit=1',
                '/TBTC/api/unstakes?limit=1',
            ],
            tables: 3,
        },
        {
            path: '/TBTC/stakes',
            latest: ['/TBTC/api/stakes?limit=1', '/TBTC/api/unstakes?limit=1'],
            tables: 1,
        },
        { path: '/TLTC/stakes', latest: [], tables: 1 },
    ];

    it.each(plans)('keeps $path reads bounded across table and stats sizes', async (plan) => {
        for (const tableRows of [10, 50]) {
            for (const scale of [1, 50]) {
                const { counter } = await ready(plan.path, { tableRows, scale });
                const urls = counter.urls();
                const stats = urls.filter((url) => STATS_PATH.test(url));
                const latest = urls.filter((url) => url.endsWith('limit=1'));
                const tables = urls.filter((url) => (
                    LIST_PATH.test(url) && !url.endsWith('limit=1')
                ));

                expect(counter.repeats()).toEqual([]);
                expect(stats).toHaveLength(3);
                expect(stats).toEqual(COINS.map((coin) => `/${coin}/api/stats/staking`));
                expect(latest).toEqual(plan.latest);
                expect(tables).toHaveLength(plan.tables);
                expect(tables.every((url) => url.includes('/api/stakes?limit='))).toBe(true);
                expect(counter.count()).toBe(3 + plan.latest.length + plan.tables);
                cleanup();
            }
        }
    });
});

describe('stakes landing contract', () => {
    it('reads the named stats endpoint and limit-one latest endpoints', async () => {
        const calls = [];
        const client = {
            read(name, params) {
                calls.push(['read', name, params]);
                return stakingStatsBody(params.COIN);
            },
            readCount(name, params) {
                calls.push(['readCount', name, params]);
                const stats = stakingStatsBody(params.COIN);
                const total = stats[name === 'stakes' ? 'stake_rows' : 'unstakes'].rows;
                return name === 'stakes'
                    ? stakeListBody(params.COIN, total)
                    : unstakeListBody(params.COIN, total);
            },
        };

        const result = await stakesLanding.load({
            client,
            network: 'testnet',
            coins: COINS,
        });

        expect(result.stakeRows).toBe(20);
        expect(calls.filter(([kind]) => kind === 'read')).toEqual(COINS.map((coin) => [
            'read',
            'stakingStats',
            { COIN: coin },
        ]));
        expect(calls.filter(([kind]) => kind === 'readCount')).toEqual([
            ['readCount', 'stakes', { COIN: 'TBTC' }],
            ['readCount', 'stakes', { COIN: 'TDOGE' }],
            ['readCount', 'unstakes', { COIN: 'TBTC' }],
        ]);
    });

    it('turns a missing stats endpoint into a counting state', async () => {
        const client = {
            read() {
                throw new RangeError('Unknown endpoint: stakingStats');
            },
            readCount() {
                throw new Error('latest reads are not expected');
            },
        };

        const result = await stakesLanding.load({
            client,
            network: 'testnet',
            coins: ['TBTC'],
        });

        expect(result).toMatchObject({
            failed: [],
            stakeRows: null,
            validRows: null,
            unstakes: null,
            months: null,
            counting: ['stake_rows', 'valid', 'unstakes', 'series'],
        });
    });
});
