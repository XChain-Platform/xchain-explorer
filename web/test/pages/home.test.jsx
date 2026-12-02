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
const blockOrder = [
    ['TLTC', '5,077,418'],
    ['TLTC', '5,077,415'],
    ['TBTC', '164,310'],
    ['TLTC', '5,077,417'],
    ['TLTC', '5,077,412'],
    ['TLTC', '5,077,414'],
    ['TLTC', '5,077,416'],
    ['TLTC', '5,077,411'],
];
const actionOrder = [
    ['TBTC', 'ISSUE', '– LMPMX4A954N'],
    ['TBTC', 'ISSUE', '– LMPMX4A2N6M'],
    ['TBTC', 'ISSUE', '– LMPMX4AALSV'],
    ['TBTC', 'SEND', '5 DOGE.BRIDGEQA'],
    ['TDOGE', 'SEND', '5 MGRTEST'],
    ['TDOGE', 'SEND', '1 BRIDGEQA'],
    ['TDOGE', 'ISSUE', '– LOCKQA'],
    ['TDOGE', 'ISSUE', '– LOCKQA'],
];
const coins = ['TBTC', 'TDOGE', 'TLTC'];
const expectedHomeUrls = [
    ...coins.flatMap((coin) => [
        `/${coin}/api/network`,
        `/${coin}/api/blocks?limit=8`,
        `/${coin}/api/actions?limit=1`,
        `/${coin}/api/sends?limit=8`,
        `/${coin}/api/mints?limit=8`,
        `/${coin}/api/issues?limit=8`,
    ]),
    '/TBTC/api/token/XCHAIN',
];
function fixtureClient() {
    const counter = createFetchCounter((url) => {
        const fixture = fixtures.get(url);
        if (!fixture) throw new Error(`Missing fixture for ${url}`);
        return { status: fixture.status, body: fixture.body };
    });
    return {
        counter,
        client: createApiClient({ fetch: counter.fetch, sleep: async () => {} }),
    };
}

function bodyRows(table) {
    return within(table).getAllByRole('row').slice(1);
}

function rowLinks(row) {
    return within(row).getAllByRole('link').map((link) => link.getAttribute('href'));
}

afterEach(cleanup);

describe('HomePage', () => {
    it('renders the approved title, search, cards, lists, and exact fixture plan without navigation', async () => {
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
        expect(screen.getByRole('searchbox', { name: 'Search the explorer' })).toBeTruthy();
        expect(counter.urls()).toEqual(expectedHomeUrls);

        expect(screen.queryByRole('navigation')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Data' })).toBeNull();
        expect(screen.queryByRole('link', { name: 'API' })).toBeNull();
        expect(screen.queryByRole('link', { name: 'About' })).toBeNull();

        const stats = screen.getByRole('region', { name: 'Network statistics' });
        expect([...stats.children].map((card) => card.textContent)).toEqual([
            'XCHAIN priceNo trades yet',
            'Actions7,539Across BTC, DOGE and LTC',
            'Tokens95',
            'Latest blocks164,310DOGE 68,127,136LTC 5,077,418',
            'Fees20 sats/vBDOGE 1,117 koinu/byteLTC 1 lits/byte',
        ]);
        expect(screen.getByRole('heading', { name: 'Latest Blocks' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Latest Actions' })).toBeTruthy();
        expect(screen.getByRole('link', { name: 'View all blocks' }).href)
            .toBe('https://legacy.example/TBTC/blocks');
        expect(screen.getByRole('link', { name: 'View all actions' }).href)
            .toBe('https://legacy.example/TBTC/actions');
    });

    it('shows eight newest blocks in order with chain badges and legacy coin links', async () => {
        const { client } = fixtureClient();
        render(<HomePage network="testnet" client={client} legacyBase="https://legacy.example" />);

        const table = await screen.findByRole('table', { name: 'Latest Blocks' });
        const rows = bodyRows(table);
        expect(rows).toHaveLength(8);
        expect(rows.map((row) => [
            within(row).getAllByText(/^(TBTC|TDOGE|TLTC)$/)[0].textContent,
            within(row).getByRole('link').textContent,
        ])).toEqual(blockOrder);
        rows.forEach((row, index) => {
            expect(rowLinks(row)).toEqual([
                `https://legacy.example/${blockOrder[index][0]}/block/${blockOrder[index][1].replaceAll(',', '')}`,
            ]);
        });
    });

    it('shows eight newest actions in order and scopes every row link to its coin', async () => {
        const { client } = fixtureClient();
        render(<HomePage network="testnet" client={client} legacyBase="https://legacy.example" />);

        const table = await screen.findByRole('table', { name: 'Latest Actions' });
        const rows = bodyRows(table);
        expect(rows).toHaveLength(8);
        expect(rows.map((row) => {
            const cells = within(row).getAllByRole('cell');
            return [cells[0].textContent, cells[1].textContent, cells[2].textContent.trim()];
        })).toEqual(actionOrder);
        rows.forEach((row, index) => {
            const coinSegment = `/${actionOrder[index][0]}/`;
            const links = rowLinks(row);
            expect(links.length).toBeGreaterThanOrEqual(3);
            expect(links[0]).toMatch(new RegExp(`^${coinSegment}tx/`));
            expect(links[1]).toMatch(new RegExp(`^${coinSegment}token/`));
            links.slice(2).forEach((href) => {
                expect(href).toMatch(new RegExp(`^${coinSegment}address/`));
            });
        });
    });
});
