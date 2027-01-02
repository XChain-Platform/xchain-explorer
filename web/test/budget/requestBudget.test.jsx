/*********************************************************************
 *
 * Copyright (c) 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *********************************************************************/

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { App } from '../../src/App.jsx';
import { createApiClient } from '../../src/api/client.js';
import {
    loadHomeActionsPage,
    loadHomeBlocksPage,
} from '../../src/pages/home/loadHome.js';
import { createMetadataReader } from '../../src/tis/loadTis.js';
import { scaleActions, scaleList } from '../fixtures/scale.js';
import { offerAnswer } from '../dispenser/offerAnswers.js';
import { createFetchCounter } from '../helpers/fetchCounter.js';
import { checkPageLoad } from '../helpers/loadCheck.js';

const FIXTURE_DIR = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/testnet');
const MANIFEST = JSON.parse(readFileSync(join(FIXTURE_DIR, 'manifest.json'), 'utf8'));
const FIXTURES = new Map(MANIFEST.files.map((entry) => [
    entry.url,
    JSON.parse(readFileSync(join(FIXTURE_DIR, entry.file), 'utf8')),
]));
const CONFIG = Object.freeze({
    defaultNetwork: 'testnet',
    legacyBase: 'https://legacy.example',
    theme: {},
});
const ADDRESS = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';
const DISPENSER_ADDRESS = 'tb1qh4c7et3crg9kf3t5wk3dks5tru2kmak72tjsmn';
const TRANSACTION = '988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb099a9';
const SEARCH_SUMMARIES = [
    '/TBTC/api/search/XCHAIN',
    '/TDOGE/api/search/XCHAIN',
    '/TLTC/api/search/XCHAIN',
];

function nonZeroSearchTotals() {
    return SEARCH_SUMMARIES.reduce((count, url) => {
        const totals = FIXTURES.get(url)?.body?.totals ?? {};
        return count + Object.values(totals)
            .filter((total) => Number.isFinite(Number(total)) && Number(total) > 0)
            .length;
    }, 0);
}

const PAGE_PLANS = Object.freeze([
    {
        page: 'home',
        path: '/testnet',
        heading: 'XChain Testnet Explorer',
        expected: 8,
        sizes: [10, 50],
    },
    {
        page: 'token VELVETDUCK',
        path: '/TDOGE/token/VELVETDUCK',
        heading: "OoakosiMo's Imaginary Secretary: Velvet Duck",
        expected: 6,
        sizes: [10, 50],
    },
    {
        page: 'token XCHAIN',
        path: '/TBTC/token/XCHAIN',
        heading: 'XCHAIN',
        expected: 5,
        sizes: [10, 50],
    },
    {
        page: 'address',
        path: `/TBTC/address/${ADDRESS}`,
        heading: ADDRESS,
        expected: 8,
        sizes: [10, 50],
    },
    {
        page: 'dispenser',
        path: '/TBTC/dispenser/39',
        heading: 'Dispenser #39',
        expected: 5,
        sizes: [10, 50],
    },
    {
        page: 'dispenser overview',
        path: `/TBTC/shop/${DISPENSER_ADDRESS}`,
        heading: DISPENSER_ADDRESS,
        expected: 5,
        sizes: [10, 50],
    },
    {
        page: 'transaction',
        path: `/TBTC/tx/${TRANSACTION}`,
        heading: /^Transaction/,
        expected: 2,
        sizes: [2, 20],
    },
    {
        page: 'search XCHAIN',
        path: '/testnet/search/XCHAIN',
        heading: 'Results for “XCHAIN”',
        expected: SEARCH_SUMMARIES.length + nonZeroSearchTotals() + 9,
        sizes: [10, 50],
    },
]);

function scaleFixtureBody(url, body, listRows, actionRows) {
    if (url.includes(`/api/transaction/${TRANSACTION}/`)) {
        return scaleActions(body, actionRows);
    }
    if (url.includes('/api/search/')) return structuredClone(body);
    if (Array.isArray(body?.data) && body.data.length > 0) {
        const scaled = scaleList(body, listRows);
        const seed = [...url].reduce(
            (hash, character) => (hash * 31 + character.charCodeAt(0)) % 1_000_000,
            0,
        );
        return {
            ...scaled,
            data: scaled.data.map((row, index) => {
                if (index < body.data.length) return row;
                const next = { ...row };
                for (const key of ['action_index', 'tx_index', 'block_index']) {
                    if (Object.hasOwn(next, key)) next[key] = String(seed * 1000 + index);
                }
                return next;
            }),
        };
    }
    return structuredClone(body);
}

function dispenserFields(fields) {
    return {
        action: 'DISPENSER',
        action_format: 0,
        block_index: '150208',
        current_expiration: 4102444800,
        payment_limits: { blocked_by: null, changing: false, buyers: [] },
        get_amount: '0.00001',
        get_coin: 'BTC',
        get_tick: null,
        give_amount: '2',
        give_escrow: '50',
        give_ownership: 0,
        give_tick: 'JAVIERTEST',
        price_stale: false,
        source: ADDRESS,
        status: 'valid',
        ...fields,
    };
}

function fixtureAnswer(url, listRows, actionRows) {
    const summaryTransaction = url.endsWith('?include=primary_action&view=summary');
    const legacyUrl = url.replace('?view=summary', '').replace('&view=summary', '');
    const fixture = FIXTURES.get(url)
        || FIXTURES.get(legacyUrl)
        || FIXTURES.get(url.replace(/\?include=primary_action&view=summary$/, ''))
        || FIXTURES.get(url.replace(/\?include=primary_action$/, ''));
    if (fixture) {
        const body = summaryTransaction
            ? {
                ...fixture.body,
                primary_action: FIXTURES.get('/TBTC/api/action/566').body,
            }
            : fixture.body;
        return {
            status: fixture.status,
            body: scaleFixtureBody(url, body, listRows, actionRows),
        };
    }

    if (/\/api\/dispensers\/[^/]+\/address\?open=1&sortorder=asc&limit=100$/.test(url)) {
        const row = (index) => dispenserFields({
            action_index: String(39 + index),
            address: DISPENSER_ADDRESS,
            current_status: 'open',
            escrow_remaining: '48',
        });
        return { body: { data: Array.from({ length: listRows }, (_, index) => row(index)), total: listRows } };
    }

    if (url.startsWith('/TBTC/api/dispensers')) {
        const { pathname, searchParams } = new URL(url, 'https://explorer.test');
        const row = (index) => dispenserFields({
            action_index: String(39 + index), address: DISPENSER_ADDRESS, current_status: 'open', escrow_remaining: '48',
        });
        const body = { data: Array.from({ length: listRows }, (_, index) => row(index)), total: listRows };
        return {
            body: offerAnswer(
                pathname.endsWith('/accepted') ? 'dispensersAccepted' : 'dispensers',
                Object.fromEntries(searchParams),
                body,
            ),
        };
    }

    if (url.endsWith(`/api/mempool/${DISPENSER_ADDRESS}/address`)) {
        return { body: { data: [], total: 0 } };
    }

    if (url.includes('/TBTC/api/action/39')) {
        return { body: dispenserFields({
            action_index: '39',
            get_address: DISPENSER_ADDRESS,
            state: { status: 'open', give_remaining: '48' },
        }) };
    }

    const tokenCounts = url.match(/^\/([^/]+)\/api\/counts\/token\/(.+)$/);
    if (tokenCounts) {
        const [, coin, tick] = tokenCounts;
        const total = (path) => Number(FIXTURES.get(`/${coin}/api/${path}?limit=1`)?.body?.total) || 0;
        return { body: [{
            history: total(`history/${tick}/token`),
            holders: total(`holders/${tick}`),
            issues: total(`issues/${tick}/token`),
            mints: total(`mints/${tick}/token`),
            sends: total(`sends/${tick}/token`),
        }] };
    }

    const addressCounts = url.match(/^\/([^/]+)\/api\/counts\/address\/(.+)$/);
    if (addressCounts) {
        const [, coin, address] = addressCounts;
        const total = (name) => Number(
            FIXTURES.get(`/${coin}/api/${name}/${address}/address?limit=1`)?.body?.total,
        ) || 0;
        return { body: [{
            credits: total('credits'),
            debits: total('debits'),
            escrows: total('escrows'),
            executions: total('executions'),
            fees: total('fees'),
            sends: total('sends'),
        }] };
    }

    if (url.endsWith('?limit=1') || url.includes('/api/bridge-transfers/')) {
        return { body: { data: [], total: 0 } };
    }

    if (url.endsWith('/api/pending?view=summary')) {
        return { body: { data: [], total: 0 } };
    }

    if (url.includes('/api/pending/')) {
        return { body: { data: [], total: 0, totals: [] } };
    }

    if (url.includes('/api/price_snapshots?limit=100')) {
        return { body: { data: [] } };
    }

    if (url.includes('/api/token/XCHAIN')) {
        return { body: { info: {}, supply: {} } };
    }

    if (url.includes('/api/markets/XCHAIN')) {
        return { body: { data: [], total: 0 } };
    }

    if (url.includes('/TLTC/api/contract/')) {
        return { body: { block_index: '0' } };
    }

    if (url.includes('/TLTC/api/action/34')) {
        return { body: { block_index: '0', source: '' } };
    }

    if (url.endsWith('?limit=25&view=summary')) {
        const countFixture = FIXTURES.get(url.replace(/\?limit=25&view=summary$/, '?limit=1'));
        if (countFixture?.body?.data?.length) {
            return {
                body: scaleFixtureBody(url, countFixture.body, listRows, 2),
            };
        }
    }

    throw new Error(`Missing fixture for ${url}`);
}

function pageClient(listRows, actionRows) {
    const counter = createFetchCounter((url) => fixtureAnswer(
        url,
        listRows,
        actionRows,
    ));
    const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });
    return {
        client,
        counter,
        readMetadata: createMetadataReader({ client, fetch: counter.fetch }),
    };
}

async function renderPlan(plan, size, interaction = null) {
    cleanup();
    window.localStorage.clear();
    window.history.replaceState(null, '', plan.path);
    const listRows = plan.page === 'transaction' ? 10 : size;
    const actionRows = plan.page === 'transaction' ? size : 2;
    const { client, counter, readMetadata } = pageClient(listRows, actionRows);

    render(
        <App
            config={CONFIG}
            client={client}
            pageProps={{ readMetadata }}
        />,
    );

    await screen.findByRole('heading', { level: 1, name: plan.heading });
    await waitFor(() => expect(counter.count()).toBe(plan.expected));

    const initialCount = counter.count();
    if (interaction) {
        interaction.open();
        await waitFor(() => expect(counter.count()).toBe(initialCount + interaction.expected));
    }

    expect(counter.repeats()).toEqual([]);
    const urls = counter.urls();
    return {
        all: urls,
        interaction: urls.slice(initialCount),
    };
}

afterEach(cleanup);

describe('request budgets across rendered fixture sizes', () => {
    it('derives sixteen bounded search reads', () => {
        expect(SEARCH_SUMMARIES).toHaveLength(3);
        expect(nonZeroSearchTotals()).toBe(4);
        expect(PAGE_PLANS.find(({ page }) => page === 'search XCHAIN').expected).toBe(16);
    });

    it.each(PAGE_PLANS)('$page keeps its exact $expected-request plan', async (plan) => {
        const [smallSize, largeSize] = plan.sizes;
        const small = await renderPlan(plan, smallSize);
        const large = await renderPlan(plan, largeSize);

        expect(checkPageLoad({
            page: plan.page,
            expected: plan.expected,
            small: small.all,
            large: large.all,
        })).toEqual([]);
        expect(small.all).toEqual(large.all);
    });
});

describe('request budgets for deferred tab reads', () => {
    const morePlans = [
        {
            label: 'token More',
            page: PAGE_PLANS[1],
            expected: 17,
        },
        {
            label: 'address More',
            page: PAGE_PLANS[3],
            expected: 25,
        },
    ];

    it.each(morePlans)('$label opens with exactly $expected new reads', async (plan) => {
        const interaction = {
            expected: plan.expected,
            open: () => fireEvent.click(screen.getByRole('button', { name: 'More' })),
        };
        const small = await renderPlan(plan.page, 10, interaction);
        const large = await renderPlan(plan.page, 50, interaction);

        expect(checkPageLoad({
            page: plan.label,
            expected: plan.expected,
            small: small.interaction,
            large: large.interaction,
        })).toEqual([]);
        expect(small.interaction).toEqual(large.interaction);
    });

    it.each([
        ['token', PAGE_PLANS[1]],
        ['address', PAGE_PLANS[3]],
    ])('%s History opens with one new read', async (label, plan) => {
        const interaction = {
            expected: 1,
            open: () => fireEvent.click(screen.getByRole('tab', { name: 'History' })),
        };
        const small = await renderPlan(plan, 10, interaction);
        const large = await renderPlan(plan, 50, interaction);

        expect(checkPageLoad({
            page: `${label} tab open`,
            expected: 1,
            small: small.interaction,
            large: large.interaction,
        })).toEqual([]);
        expect(small.interaction).toEqual(large.interaction);
    });
});

describe('request budgets for home paging', () => {
    const coins = ['TBTC', 'TDOGE', 'TLTC'];
    const chains = coins.map((coin) => ({ coin, actionsTotal: 2000, latest: [] }));
    const blockChains = coins.map((coin) => ({ coin, blocksTotal: 2000, blocks: [] }));
    const currentRows = coins.flatMap((coin, index) => (
        Array.from({ length: index === 0 ? 9 : 8 }, () => ({ coin }))
    ));

    function countedClient() {
        const reads = [];
        return {
            reads,
            client: {
                read: async (resource, params, { query }) => {
                    reads.push({ coin: params.COIN, page: query.page ?? 1, resource });
                    const start = ((query.page ?? 1) - 1) * query.limit;
                    const data = Array.from({ length: query.limit }, (_, index) => {
                        const actionIndex = `${params.COIN}-${start + index}`;
                        if (resource === 'actions') {
                            return { action_index: actionIndex, source: `source-${actionIndex}` };
                        }
                        if (resource === 'blocks') {
                            return { block_index: String(10_000 - start - index) };
                        }
                        return {
                            action: 'SEND',
                            action_index: actionIndex,
                            details: {},
                            timestamp: String(10_000 - start - index),
                        };
                    });
                    return { data, total: 2000 };
                },
            },
        };
    }

    it('keeps Next reads fixed from page 1 and page 40', async () => {
        const first = countedClient();
        await loadHomeActionsPage(
            first.client,
            chains,
            'next',
            [0, 0, 0],
            currentRows,
            25,
        );
        await loadHomeBlocksPage(first.client, blockChains, 'next', [0, 0, 0], currentRows, 25);
        const fortieth = countedClient();
        await loadHomeActionsPage(
            fortieth.client,
            chains,
            'next',
            [325, 325, 325],
            currentRows,
            25,
        );
        await loadHomeBlocksPage(
            fortieth.client,
            blockChains,
            'next',
            [325, 325, 325],
            currentRows,
            25,
        );

        expect(first.reads).toHaveLength(fortieth.reads.length);
        expect(first.reads).toHaveLength(9);
        for (const coin of coins) {
            for (const resource of ['blocks', 'history', 'actions']) {
                const count = (reads) => reads.filter((read) => (
                    read.coin === coin && read.resource === resource
                )).length;
                expect(count(first.reads)).toBe(count(fortieth.reads));
                expect(count(first.reads)).toBeLessThanOrEqual(2);
            }
        }
    });
});
