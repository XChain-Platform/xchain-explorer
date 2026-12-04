// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ListPage } from '../../../src/templates/ListPage.jsx';
import { configs } from '../../../src/templates/lists/network.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('Network list configs', () => {
    it('defines each Network data menu path and its API endpoint', () => {
        expect(configs.map(({ path, endpoint, title }) => ({ path, endpoint, title }))).toEqual([
            { path: 'peers', endpoint: 'peers', title: 'P2P Peers' },
            {
                path: 'consensus_state',
                endpoint: 'consensusState',
                title: 'Consensus State',
            },
            { path: 'configs', endpoint: 'configs', title: 'Config Oracle' },
            {
                path: 'telemetry_pings',
                endpoint: 'telemetryPings',
                title: 'Node Telemetry',
            },
        ]);
    });

    it.each(configs)('renders $path through ListPage with its schema fixture', async (page) => {
        const fixture = schemaFixture(page.endpoint);
        const client = { read: vi.fn().mockResolvedValue(fixture) };

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path={page.path}
                client={client}
                pageConfig={page}
            />,
        );

        expect(screen.getByRole('heading', { name: page.title })).toBeTruthy();
        const table = await screen.findByRole('table');
        expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent))
            .toEqual(page.columns.map(({ label }) => label));
        expect(within(table).getAllByRole('row')).toHaveLength(2);
        expect(client.read).toHaveBeenCalledWith(
            page.endpoint,
            { COIN: 'TBTC' },
            { query: { limit: 10 } },
        );
    });

    it('derives the peer type and telemetry location shown by the old pages', async () => {
        const pages = configs.filter(({ path }) => ['peers', 'telemetry_pings'].includes(path));
        const rows = {
            peers: { addr: 'peer.example:8432', is_seed: 1 },
            telemetryPings: { country: 'US', region: 'CA' },
        };

        for (const page of pages) {
            const client = {
                read: vi.fn().mockResolvedValue({
                    ...schemaFixture(page.endpoint),
                    total: 1,
                    data: [rows[page.endpoint]],
                }),
            };
            const view = render(
                <ListPage
                    coin="TBTC"
                    network="testnet"
                    path={page.path}
                    client={client}
                    pageConfig={page}
                />,
            );

            expect(await screen.findByText(page.path === 'peers' ? 'Seed' : 'US / CA')).toBeTruthy();
            view.unmount();
        }
    });
});
