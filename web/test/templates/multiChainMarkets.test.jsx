// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import endpoints from '../../src/api/endpoints.json';
import { ListPage } from '../../src/templates/ListPage.jsx';
import { configs } from '../../src/templates/lists/orders.js';

const markets = configs.find(({ path }) => path === 'markets');
const marketsEndpoint = endpoints[markets.endpoint];
const fixtures = {
    TBTC: [{
        id: 'btc-market',
        tick1: 'ALPHA',
        tick2: 'BTC',
        last_updated: '1796061937',
    }],
    TDOGE: [{
        id: 'doge-market',
        tick1: 'BRAVO',
        tick2: 'DOGE',
        last_updated: '1796061939',
    }],
    TLTC: [{
        id: 'ltc-market',
        tick1: 'CHARLIE',
        tick2: 'LTC',
        last_updated: '1796061938',
    }],
};

function fixtureClient() {
    return {
        read: vi.fn(async (_resource, { COIN }) => ({
            data: fixtures[COIN],
            total: fixtures[COIN].length,
        })),
    };
}

function listCalls(client) {
    return client.read.mock.calls.filter(([resource]) => endpoints[resource] === marketsEndpoint);
}

function statsCalls(client) {
    return client.read.mock.calls.filter(([resource]) => resource === 'marketStats');
}

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('multi-chain Markets list', () => {
    it('merges by last update and uses each market chain for its icon and links', async () => {
        const client = fixtureClient();

        render(
            <ListPage
                network="testnet"
                path="markets"
                client={client}
                pageConfig={markets}
            />,
        );

        const table = await screen.findByRole('table');
        const rows = within(table).getAllByRole('row').slice(1);
        expect(rows.map((row) => row.cells[0].textContent)).toEqual([
            'BRAVO/DOGE', 'CHARLIE/LTC', 'ALPHA/BTC',
        ]);
        expect(within(table).getAllByRole('columnheader').at(-1).textContent).toBe('View');

        const expected = [
            ['TDOGE', 'BRAVO', 'DOGE'],
            ['TLTC', 'CHARLIE', 'LTC'],
            ['TBTC', 'ALPHA', 'BTC'],
        ];
        rows.forEach((row, index) => {
            const [coin, tick1, tick2] = expected[index];
            const badge = within(row).getByRole('img', { name: coin });
            expect(badge.closest('td')).toBe(row.cells[0]);

            const href = `/${coin}/market/${tick1}/${tick2}`;
            const viewCell = row.cells[row.cells.length - 1];
            expect(within(row.cells[0]).getByRole('link').getAttribute('href')).toBe(href);
            expect(within(viewCell).getByRole('link', { name: 'View' }).getAttribute('href'))
                .toBe(href);
            expect(viewCell.className).toContain('numeric');
        });

        await waitFor(() => expect(listCalls(client)).toHaveLength(3));
        expect(listCalls(client).map(([, { COIN }]) => COIN)).toEqual([
            'TBTC', 'TDOGE', 'TLTC',
        ]);
        expect(statsCalls(client)).toHaveLength(3);
        for (const coin of ['TBTC', 'TDOGE', 'TLTC']) {
            expect(statsCalls(client).filter(([, { COIN }]) => COIN === coin)).toHaveLength(1);
        }
    });

    it('keeps a coin Markets route single-chain', async () => {
        const client = fixtureClient();

        render(
            <ListPage
                coin="TDOGE"
                network="testnet"
                path="markets"
                client={client}
                pageConfig={markets}
            />,
        );

        await screen.findByRole('table');
        expect(listCalls(client)).toHaveLength(1);
        expect(listCalls(client)[0]).toEqual([
            'markets',
            { COIN: 'TDOGE' },
            { query: { limit: 10 } },
        ]);
    });
});
