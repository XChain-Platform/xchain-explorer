/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createApiClient } from '../../src/api/client.js';
import { HomePage } from '../../src/pages/home/HomePage.jsx';
import { createFetchCounter } from '../helpers/fetchCounter.js';

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/testnet');
const manifest = JSON.parse(readFileSync(join(fixtureDir, 'manifest.json'), 'utf8'));
const fixtures = new Map(manifest.files.map((entry) => [
    entry.url,
    JSON.parse(readFileSync(join(fixtureDir, entry.file), 'utf8')),
]));
const coins = ['TBTC', 'TDOGE', 'TLTC'];
const expectedHomeUrls = [
    ...coins.map((coin) => `/${coin}/api/home?limit=10&view=summary`),
    '/TBTC/api/token/XCHAIN',
    '/TBTC/api/price_snapshots?limit=100',
    ...coins.map((coin) => `/${coin}/api/pending?view=summary`),
];

function fixtureBody(url) {
    const direct = fixtures.get(url);
    if (direct) return direct;
    if (url.endsWith('/api/pending?view=summary')) return { status: 200, body: { data: [], total: 0 } };

    const homeMatch = url.match(/^\/(TBTC|TDOGE|TLTC)\/api\/home\?limit=10&view=summary$/);
    if (homeMatch) {
        const coin = homeMatch[1];
        const network = fixtureBody(`/${coin}/api/network`);
        const blocks = fixtureBody(`/${coin}/api/blocks?limit=10`);
        const history = fixtureBody(`/${coin}/api/history?limit=10`);
        const actions = fixtureBody(`/${coin}/api/actions?limit=10`);
        return {
            status: 200,
            body: {
                network: network.body,
                blocks: blocks.body,
                history: history.body,
                actionsTotal: actions.body.total,
            },
        };
    }

    const match = url.match(/^\/(TBTC|TDOGE|TLTC)\/api\/(blocks|history|actions)\?limit=10$/);
    if (!match) return null;
    const [, coin, resource] = match;
    if (resource === 'blocks') return fixtures.get(`/${coin}/api/blocks?limit=8`);
    if (resource === 'actions') return fixtures.get(`/${coin}/api/actions?limit=1`);

    const data = ['sends', 'mints', 'issues'].flatMap((name) => (
        fixtures.get(`/${coin}/api/${name}?limit=8`)?.body?.data ?? []
    )).map((row) => ({ ...row, details: { ...row } }));
    return { status: 200, body: { data } };
}

const blockOrder = [
    ['TLTC', '5,077,418'],
    ['TLTC', '5,077,415'],
    ['TBTC', '164,310'],
    ['TLTC', '5,077,417'],
    ['TLTC', '5,077,412'],
    ['TLTC', '5,077,414'],
    ['TLTC', '5,077,416'],
    ['TLTC', '5,077,411'],
    ['TLTC', '5,077,413'],
    ['TBTC', '164,306'],
];

const actionOrder = coins.flatMap((coin, chainOrder) => (
    fixtureBody(`/${coin}/api/history?limit=10`).body.data.map((action) => ({
        ...action,
        coin,
        chainOrder,
    }))
)).sort((left, right) => (
    Number(right.timestamp) - Number(left.timestamp)
    || left.chainOrder - right.chainOrder
    || (left.coin === right.coin
        ? Number(right.action_index) - Number(left.action_index)
        : 0)
)).slice(0, 10).map(({ coin, action, action_index: actionIndex }) => (
    [coin, action, actionIndex]
));

function fixtureClient() {
    const counter = createFetchCounter((url) => {
        const fixture = fixtureBody(url);
        if (!fixture) throw new Error(`Missing fixture for ${url}`);
        return { status: fixture.status, body: fixture.body };
    });
    return {
        counter,
        client: createApiClient({ fetch: counter.fetch, sleep: async () => {} }),
    };
}

function rowLinks(row) {
    return within(row).getAllByRole('link').map((link) => link.getAttribute('href'));
}

afterEach(cleanup);

describe('HomePage', () => {
    it('renders the approved title, cards, lists, and exact fixture plan without navigation', async () => {
        const { client, counter } = fixtureClient();
        render(
            <HomePage
                network="testnet"
                client={client}
                legacyBase="https://legacy.example"
            />,
        );

        expect(await screen.findByRole('heading', {
            level: 1,
            name: 'XChain Testnet Explorer',
        })).toBeTruthy();
        expect(screen.queryByRole('searchbox')).toBeNull();
        expect(counter.urls()).toEqual(expectedHomeUrls);

        expect(screen.queryByRole('navigation')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Data' })).toBeNull();
        expect(screen.queryByRole('link', { name: 'API' })).toBeNull();
        expect(screen.queryByRole('link', { name: 'About' })).toBeNull();

        const stats = screen.getByRole('region', { name: 'Network statistics' });
        await within(stats).findByRole('link', { name: '1 pending action' });
        expect([...stats.children].map((card) => card.textContent)).toEqual([
            'XCHAIN priceNo trades yet',
            'Actions7,539Across BTC, DOGE and LTC1 pending',
            'Tokens95',
            'Latest blocks164,310DOGE 68,127,136LTC 5,077,418',
            'Fees20 sats/vBDOGE 1,117 koinu/byteLTC 1 lits/byte',
        ]);
        expect(screen.getByRole('heading', { name: 'Latest Blocks' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Latest Actions' })).toBeTruthy();
        expect(screen.getByRole('link', { name: 'View all blocks' }).getAttribute('href'))
            .toBe('/TBTC/blocks');
        expect(screen.getByRole('link', { name: 'View all actions' }).getAttribute('href'))
            .toBe('/TBTC/actions');
    });

    it('shows 10 newest blocks in time order with local coin links', async () => {
        const { client } = fixtureClient();
        render(<HomePage network="testnet" client={client} legacyBase="https://legacy.example" />);

        const list = await screen.findByRole('list', { name: 'Latest Blocks' });
        const rows = within(list).getAllByRole('listitem');
        expect(rows).toHaveLength(10);
        expect(rows.map((row) => within(row).getByRole('link').textContent.trim()))
            .toEqual(blockOrder.map(([, height]) => height));
        rows.forEach((row, index) => {
            expect(rowLinks(row)).toEqual([
                `/${blockOrder[index][0]}/block/${blockOrder[index][1].replaceAll(',', '')}`,
            ]);
        });
    });

    it('shows 10 newest actions in time order and scopes every row link to its coin', async () => {
        const { client } = fixtureClient();
        render(<HomePage network="testnet" client={client} legacyBase="https://legacy.example" />);

        const list = await screen.findByRole('list', { name: 'Latest Actions' });
        const rows = within(list).getAllByRole('listitem');
        expect(rows).toHaveLength(10);
        expect(rows.map((row) => (
            row.firstElementChild.textContent
        ))).toEqual(actionOrder.map(([, action]) => action));
        rows.forEach((row, index) => {
            const coinSegment = `/${actionOrder[index][0]}/`;
            expect(row.firstElementChild.matches('span[data-bubble]')).toBe(true);
            expect(row.firstElementChild.querySelector('a')).toBeNull();
            [...row.querySelectorAll('a[href]')].forEach((link) => {
                expect(link.getAttribute('href').startsWith(coinSegment)).toBe(true);
            });
        });
    });
});
