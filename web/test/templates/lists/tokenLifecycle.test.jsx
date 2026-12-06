// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VIEW_LISTS } from '../../../src/lists/columns.js';
import { ListPage } from '../../../src/templates/ListPage.jsx';
import { configs } from '../../../src/templates/lists/tokenLifecycle.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

const expectedColumns = Object.freeze({
    tokens: ['Block', 'Time', 'Token', 'Total Supply', 'Max Supply', 'Max Mint', 'Locks'],
    collectibles: ['Token', 'Edition', 'Mint', 'Description', 'Owner'],
    issues: ['Block', 'Time', 'Token', 'Description', 'Max Supply', 'Max Mint', 'Locks'],
    mints: ['Block', 'Time', 'Source', 'Token', 'Amount', 'Destination'],
    destroys: ['Block', 'Time', 'Source', 'Token', 'Quantity'],
    callbacks: ['Block', 'Time', 'Source', 'Token', 'Callback Token', 'Quantity'],
});

function expectedRenderedColumns(config, response) {
    const row = response.data?.[0] ?? {};
    const hasViewIdentifier = row.action_index !== undefined || row.tx_hash !== undefined;
    const isViewList = Object.values(VIEW_LISTS).some((lists) => lists.has(config.path));
    return [
        ...expectedColumns[config.path],
        ...(isViewList || hasViewIdentifier ? ['View'] : []),
    ];
}

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('Token Lifecycle list configs', () => {
    it('registers every Token Lifecycle Data menu path with shared list cells', () => {
        expect(configs.map(({ path }) => path)).toEqual(Object.keys(expectedColumns));

        for (const config of configs) {
            expect(config.endpoint).toBe(config.path);
            expect(config.title).toBeTruthy();
            expect(config.icon).toBeTypeOf('object');
            expect(config.columns.map(({ label }) => label)).toEqual(expectedColumns[config.path]);
            expect(config.columns.every(({ render: renderCell }) => (
                typeof renderCell === 'function'
            ))).toBe(true);
        }
    });

    it.each(configs)('renders $path through ListPage with its schema fixture', async (config) => {
        const fixture = schemaFixture(config.endpoint);
        const client = { read: vi.fn().mockResolvedValue(fixture) };

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path={config.path}
                client={client}
                pageConfig={config}
            />,
        );

        expect(screen.getByRole('heading', { name: config.title })).toBeTruthy();
        const table = await screen.findByRole('table');
        expect(within(table).getAllByRole('columnheader').map((header) => header.textContent))
            .toEqual(expectedRenderedColumns(config, fixture));
        expect(within(table).getAllByRole('row')).toHaveLength(2);
        expect(client.read.mock.calls[0][0]).toBe(config.endpoint);
    });

    it('renders token icons and named lock icons in lifecycle rows', async () => {
        const config = configs.find(({ path }) => path === 'tokens');
        const fixture = schemaFixture(config.endpoint);
        fixture.data[0] = {
            ...fixture.data[0],
            tick: 'XCHAIN',
            lock_max_supply: 1,
            lock_mint: 1,
        };
        const client = { read: vi.fn().mockResolvedValue(fixture) };

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path={config.path}
                client={client}
                pageConfig={config}
            />,
        );

        const table = await screen.findByRole('table');
        const tokenLink = within(table).getByRole('link', { name: 'XCHAIN' });
        expect(tokenLink.querySelector('img')?.getAttribute('src'))
            .toBe('/icon/BTC/testnet/XCHAIN.png');
        expect(within(table).getByLabelText('Max supply locked').classList.contains('lucide-coins'))
            .toBe(true);
        expect(within(table).getByLabelText('Mint locked').classList.contains('lucide-printer'))
            .toBe(true);
    });
});
