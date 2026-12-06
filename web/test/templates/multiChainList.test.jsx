// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ListPage } from '../../src/templates/ListPage.jsx';
import { configs } from '../../src/templates/lists/tokenLifecycle.js';
import { menuLinks } from '../../src/shell/menuLinks.js';

const tokens = configs.find(({ path }) => path === 'tokens');
const fixtures = {
    TBTC: [{ action_index: '20', block_index: '200', tick: 'BTC20', timestamp: 20 }],
    TDOGE: [{ action_index: '30', block_index: '300', tick: 'DOGE30', timestamp: 30 }],
    TLTC: [{ action_index: '10', block_index: '100', tick: 'LTC10', timestamp: 10 }],
};

function fixtureClient() {
    return {
        read: vi.fn(async (_resource, { COIN }) => ({
            data: fixtures[COIN],
            total: fixtures[COIN].length,
        })),
    };
}

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('multi-chain ListPage', () => {
    it('merges three chains, marks Block, and uses each row coin for links', async () => {
        const client = fixtureClient();

        render(
            <ListPage
                network="testnet"
                path="tokens"
                client={client}
                pageConfig={tokens}
            />,
        );

        expect(screen.getByRole('heading', { name: 'Tokens' })).toBeTruthy();
        expect(screen.getByText('All chains · Testnet')).toBeTruthy();
        const table = await screen.findByRole('table');
        const rows = within(table).getAllByRole('row').slice(1);
        expect(rows.map((row) => row.cells[2].textContent)).toEqual([
            'DOGE30', 'BTC20', 'LTC10',
        ]);

        const expected = [
            ['TDOGE', '300', 'DOGE30', '30'],
            ['TBTC', '200', 'BTC20', '20'],
            ['TLTC', '100', 'LTC10', '10'],
        ];
        rows.forEach((row, index) => {
            const [coin, block, tick, action] = expected[index];
            const badge = within(row).getByRole('img', { name: coin });
            expect(badge.closest('td')).toBe(row.cells[0]);
            expect(within(row).getByRole('link', { name: block }).getAttribute('href'))
                .toBe(`/${coin}/block/${block}`);
            expect(within(row).getByRole('link', { name: tick }).getAttribute('href'))
                .toBe(`/${coin}/token/${tick}`);
            expect(within(row).getByRole('link', { name: `View action ${action}` }).getAttribute('href'))
                .toBe(`/${coin}/action/${action}`);
        });

        await waitFor(() => expect(client.read).toHaveBeenCalledTimes(3));
        expect(client.read.mock.calls.map(([, { COIN }]) => COIN)).toEqual([
            'TBTC', 'TDOGE', 'TLTC',
        ]);
        expect(menuLinks({ network: 'testnet' }).phoneNav.find(
            ({ label }) => label === 'Tokens',
        ).href).toBe('/testnet/tokens');
    });

    it('names the selected chain and makes only one read', async () => {
        window.localStorage.setItem('xchain-explorer.pref.chain', 'BTC');
        const client = fixtureClient();

        render(
            <ListPage
                network="testnet"
                path="tokens"
                client={client}
                pageConfig={tokens}
            />,
        );

        expect(screen.getByText('Bitcoin BTC · Testnet')).toBeTruthy();
        await screen.findByRole('table');
        expect(client.read).toHaveBeenCalledTimes(1);
        expect(client.read.mock.calls[0][1]).toEqual({ COIN: 'TBTC' });
    });

    it('puts the chain mark in the first column when there is no Block column', async () => {
        window.localStorage.setItem('xchain-explorer.pref.chain', 'BTC');
        const client = fixtureClient();
        const pageConfig = {
            path: 'plain_tokens',
            endpoint: 'tokens',
            title: 'Plain tokens',
            multiChain: true,
            columns: [{ label: 'Token', field: 'tick', link: 'token' }],
        };

        render(
            <ListPage
                network="testnet"
                path="plain_tokens"
                client={client}
                pageConfig={pageConfig}
            />,
        );

        const row = (await screen.findAllByRole('row'))[1];
        expect(within(row).getByRole('img', { name: 'TBTC' }).closest('td')).toBe(row.cells[0]);
        expect(within(row).getByRole('link', { name: 'BTC20' }).getAttribute('href'))
            .toBe('/TBTC/token/BTC20');
    });
});
