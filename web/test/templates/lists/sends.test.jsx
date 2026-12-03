// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { configs } from '../../../src/templates/lists/sends.js';
import { ListPage } from '../../../src/templates/ListPage.jsx';
import { schemaFixture } from '../../helpers/schemaFixture.js';

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('Sends list', () => {
    it('uses grouped shared cells and the sends endpoint', () => {
        expect(configs).toHaveLength(1);
        expect(configs[0]).toMatchObject({
            path: 'sends',
            endpoint: 'sends',
            title: 'Sends',
            mapRows: expect.any(Function),
        });
        expect(configs[0].columns.map(({ label, key }) => [label, key])).toEqual([
            ['Block', 'block_index'],
            ['Time', 'timestamp'],
            ['Source', 'source'],
            ['Details', 'details'],
        ]);
        expect(configs[0].columns.every(({ render: renderCell }) => (
            typeof renderCell === 'function'
        ))).toBe(true);
    });

    it.each(configs)('renders $path against its endpoint schema', async (config) => {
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
        expect(table).toBeTruthy();
        expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(
            [...config.columns.map(({ label }) => label), 'View'],
        );
        expect(client.read).toHaveBeenCalledWith(
            config.endpoint,
            { COIN: 'TBTC' },
            { query: { limit: 25 } },
        );

        const [row] = fixture.data;
        expect(screen.getByRole('link', { name: `${row.amount} ${row.tick}` }).getAttribute('href'))
            .toBe(`/TBTC/token/${encodeURIComponent(row.tick)}`);
        expect(screen.getByRole('link', { name: row.source }).getAttribute('href'))
            .toBe(`/TBTC/address/${encodeURIComponent(row.source)}`);
        expect(screen.getByRole('link', { name: row.destination }).getAttribute('href'))
            .toBe(`/TBTC/address/${encodeURIComponent(row.destination)}`);
    });
});
