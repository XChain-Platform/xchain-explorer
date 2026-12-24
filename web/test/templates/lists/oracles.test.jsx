// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ListPage } from '../../../src/templates/ListPage.jsx';
import { configs } from '../../../src/templates/lists/oracles.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

afterEach(cleanup);

const expected = [
    {
        path: 'prices',
        endpoint: 'prices',
        title: 'Prices',
        columns: [
            'Block', 'Time', 'Source', 'Type', 'Coin', 'Token',
            'Fiat', 'Rounds', 'Pairs', 'Value', 'Fee',
        ],
    },
    {
        path: 'oracle_prices',
        endpoint: 'oraclePrices',
        title: 'Oracle Prices',
        columns: ['Time', 'Chain', 'Source', 'Token', 'Fiat', 'Value'],
    },
    {
        path: 'price_snapshots',
        endpoint: 'priceSnapshots',
        title: 'Price Rounds',
        columns: [
            'Time', 'Ref Block', 'Ref Chain', 'Pair', 'Price',
            'Validators', 'Round', 'Status',
        ],
    },
    {
        path: 'attestations',
        endpoint: 'attestations',
        title: 'Attestations',
        columns: [
            'Block', 'Time', 'Source', 'Type', 'Provider',
            'Request ID', 'Response', 'Action Status',
        ],
    },
    {
        path: 'anchors',
        endpoint: 'anchors',
        title: 'Anchors',
        columns: [
            'Block', 'Time', 'Chain', 'Network', 'Version',
            'Checkpoint Seq', 'Snapshot Block', 'Matches',
        ],
    },
];

describe('oracle list configs', () => {
    it('covers every Oracles data-menu path', () => {
        expect(configs.map(({ path, endpoint, title, columns }) => ({
            path,
            endpoint,
            title,
            columns: columns.map(({ label }) => label),
        }))).toEqual(expected);
        expect(configs.every(({ columns }) => (
            columns.every(({ render: renderCell }) => typeof renderCell === 'function')
        ))).toBe(true);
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
        expect(await screen.findByRole('table')).toBeTruthy();
        expect(screen.getAllByRole('columnheader').map((header) => header.textContent))
            .toEqual(config.columns.map(({ label }) => label));
        expect(client.read).toHaveBeenCalledWith(
            config.endpoint,
            { COIN: 'TBTC' },
            { query: { limit: 10 } },
        );
    });

    it('shows v? and dashes for an anchor refused for its version', () => {
        const { columns } = configs.find(({ path }) => path === 'anchors');
        const row = { chain: 'TESTNET', network: '155000', version: 3, checkpoint_seq: 9,
            snapshot_block: 155000, match_count: 4 };
        const cells = (status) => columns.slice(2).map((column) => column.render({ ...row, status }, 0, {}));

        expect(cells('invalid: VERSION (unknown)')).toEqual(['\u2013', '\u2013', 'v?', '\u2013', '\u2013', '\u2013']);
        expect(cells('valid')).toEqual(['TESTNET', '155000', '3', '9', '155,000', '4']);
    });
});
