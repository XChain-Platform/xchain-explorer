// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ListPage } from '../../../src/templates/ListPage.jsx';
import { configs } from '../../../src/templates/lists/transfers.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

const EXPECTED = Object.freeze([
    Object.freeze({
        path: 'sweeps',
        endpoint: 'sweeps',
        title: 'Sweeps',
        columns: Object.freeze([
            ['Block', 'block_index'],
            ['Time', 'timestamp'],
            ['Source', 'source'],
            ['Destination', 'destination'],
            ['Balances', 'balances'],
            ['Ownerships', 'ownerships'],
            ['Escrows', 'orders'],
        ]),
    }),
    Object.freeze({
        path: 'airdrops',
        endpoint: 'airdrops',
        title: 'Airdrops',
        columns: Object.freeze([
            ['Block', 'block_index'],
            ['Time', 'timestamp'],
            ['Source', 'source'],
            ['Token', 'tick'],
            ['Amount', 'amount'],
            ['Memo', 'memo'],
        ]),
    }),
    Object.freeze({
        path: 'dividends',
        endpoint: 'dividends',
        title: 'Dividends',
        columns: Object.freeze([
            ['Block', 'block_index'],
            ['Time', 'timestamp'],
            ['Source', 'source'],
            ['Token', 'tick'],
            ['Dividend Token', 'dividend_tick'],
            ['Amount Per Unit', 'amount'],
        ]),
    }),
]);

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('Transfers list configs', () => {
    it('registers every remaining Transfers path with the old page columns', () => {
        expect(configs).toHaveLength(EXPECTED.length);

        for (const [index, expected] of EXPECTED.entries()) {
            const config = configs[index];
            expect(config).toMatchObject({
                path: expected.path,
                endpoint: expected.endpoint,
                title: expected.title,
            });
            expect(config.icon).toBeTypeOf('object');
            expect(config.columns.map(({ label, key }) => [label, key]))
                .toEqual(expected.columns);
            expect(config.columns.every(({ render: renderCell }) => (
                typeof renderCell === 'function'
            ))).toBe(true);
        }
    });

    it('combines every sweep escrow field in the old Escrows column', () => {
        const sweeps = configs.find(({ path }) => path === 'sweeps');
        const escrows = sweeps.columns.find(({ label }) => label === 'Escrows');

        expect(escrows.render({ orders: '2', swaps: '3', dispensers: '5' })).toBe('10');
        expect(escrows.render({ orders: null, swaps: null, dispensers: null })).toBe('–');
    });

    it.each(EXPECTED)('renders $path through ListPage against its endpoint schema', async (expected) => {
        const config = configs.find(({ path }) => path === expected.path);
        const fixture = schemaFixture(expected.endpoint, { total: 1 });
        const client = { read: vi.fn().mockResolvedValue(fixture) };

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path={expected.path}
                client={client}
                pageConfig={config}
            />,
        );

        expect(screen.getByRole('heading', { name: expected.title })).toBeTruthy();
        const table = await screen.findByRole('table');
        expect(within(table).getAllByRole('columnheader').map((header) => header.textContent))
            .toEqual([...expected.columns.map(([label]) => label), 'View']);
        expect(within(table).getAllByRole('row')).toHaveLength(2);
        expect(client.read).toHaveBeenCalledWith(
            expected.endpoint,
            { COIN: 'TBTC' },
            { query: { limit: 25 } },
        );
    });
});
