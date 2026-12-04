// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VIEW_LISTS } from '../../../src/lists/columns.js';
import { ListPage } from '../../../src/templates/ListPage.jsx';
import { configs } from '../../../src/templates/lists/dataAndCrossChain.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

const EXPECTED = Object.freeze({
    broadcasts: ['Block', 'Time', 'Source', 'Message', 'Value', 'Fee'],
    messages: [
        'Block',
        'Time',
        'Source',
        'Destination',
        'Plaintext Message',
        'Encrypted Message',
    ],
    files: ['Block', 'Time', 'Source', 'Name', 'Type', 'Title'],
    xcalls: [
        'Block',
        'Time',
        'Source Contract',
        'Target Chain',
        'Target Contract',
        'Method',
        'Status',
    ],
    cross_chain_matches: [
        'Snapshot Block',
        'Network',
        'Match',
        'A Chain',
        'A Token',
        'A Amount',
        'B Chain',
        'B Token',
        'B Amount',
        'Status',
    ],
    cross_chain_settlements: ['Block', 'Time', 'Match', 'Local Action'],
});

function expectedColumns(config, response) {
    const row = response.data?.[0] ?? {};
    const hasViewIdentifier = row.action_index !== undefined || row.tx_hash !== undefined;
    const isViewList = Object.values(VIEW_LISTS).some((lists) => lists.has(config.path));
    return [...EXPECTED[config.path], ...(isViewList || hasViewIdentifier ? ['View'] : [])];
}

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('data and cross-chain list configs', () => {
    it('exports one config for every Data menu path', () => {
        expect(configs.map(({ path }) => path)).toEqual(Object.keys(EXPECTED));
        expect(configs.every(Object.isFrozen)).toBe(true);
        expect(configs.every(({ columns }) => Object.isFrozen(columns))).toBe(true);
    });

    it.each(configs)('renders $path against its endpoint schema', async (config) => {
        const response = schemaFixture(config.endpoint, { total: 1 });
        const client = { read: vi.fn().mockResolvedValue(response) };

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
            expectedColumns(config, response),
        );
        expect(screen.getAllByRole('row')).toHaveLength(2);
        expect(client.read).toHaveBeenCalledWith(
            config.endpoint,
            { COIN: 'TBTC' },
            { query: { limit: 10 } },
        );
    });
});
