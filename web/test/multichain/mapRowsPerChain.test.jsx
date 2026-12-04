// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { groupSends } from '../../src/templates/lists/sends.js';
import { ListPage } from '../../src/templates/ListPage.jsx';

function sendLeg(coin, recipient, timestamp) {
    return {
        action_index: '9',
        amount: '1',
        destination: `${coin}-recipient-${recipient}`,
        source: `${coin}-source`,
        tick: 'TOKEN',
        timestamp,
    };
}

const fixtures = {
    TBTC: Array.from({ length: 12 }, (_, index) => sendLeg('TBTC', index, '20')),
    TDOGE: [sendLeg('TDOGE', 0, '10')],
    TLTC: [],
};

const pageConfig = {
    path: 'grouped_sends',
    endpoint: 'sends',
    title: 'Grouped sends',
    multiChain: true,
    mapRows: groupSends,
    columns: [
        { label: 'Action', field: 'action_index' },
        { label: 'Recipients', field: (row) => row.details.sends.length },
    ],
};

function fixtureClient() {
    return {
        read: vi.fn(async (_resource, { COIN }) => ({
            data: fixtures[COIN],
            total: fixtures[COIN].length === 0 ? 0 : 1,
        })),
    };
}

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('multi-chain row mapping', () => {
    it('groups each chain before merging and slicing the global page', async () => {
        const client = fixtureClient();

        render(
            <ListPage
                network="testnet"
                path="grouped_sends"
                client={client}
                pageConfig={pageConfig}
            />,
        );

        const table = await screen.findByRole('table');
        const rows = within(table).getAllByRole('row').slice(1);
        expect(rows).toHaveLength(2);
        expect(within(rows[0]).getByRole('img', { name: 'TBTC' })).toBeTruthy();
        expect(within(rows[1]).getByRole('img', { name: 'TDOGE' })).toBeTruthy();
        expect(rows.map((row) => row.cells[0].textContent)).toEqual(['9', '9']);
        expect(rows.map((row) => row.cells[1].textContent)).toEqual(['12', '1']);

        await waitFor(() => expect(client.read).toHaveBeenCalledTimes(3));
        expect(client.read.mock.calls.map(([, , { query }]) => query)).toEqual([
            { limit: 10 },
            { limit: 10 },
            { limit: 10 },
        ]);
    });

    it('keeps single-chain row mapping in ListPage', async () => {
        const client = fixtureClient();

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path="grouped_sends"
                client={client}
                pageConfig={pageConfig}
            />,
        );

        const table = await screen.findByRole('table');
        const rows = within(table).getAllByRole('row').slice(1);
        expect(rows).toHaveLength(1);
        expect(rows[0].cells[0].textContent).toBe('9');
        expect(rows[0].cells[1].textContent).toBe('12');
        expect(within(rows[0]).queryByRole('img')).toBeNull();
        expect(client.read).toHaveBeenCalledWith(
            'sends',
            { COIN: 'TBTC' },
            { query: { limit: 10 } },
        );
    });
});
