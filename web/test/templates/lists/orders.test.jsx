// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ListPage } from '../../../src/templates/ListPage.jsx';
import { configs } from '../../../src/templates/lists/orders.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

function page(path) {
    return configs.find((config) => config.path === path);
}

function renderPage(path, row) {
    const pageConfig = page(path);
    const client = {
        read: vi.fn().mockResolvedValue({
            ...schemaFixture(pageConfig.endpoint),
            total: 1,
            data: [row],
        }),
    };
    render(
        <ListPage
            coin="TBTC"
            network="testnet"
            path={path}
            client={client}
            pageConfig={pageConfig}
        />,
    );
    return client;
}

describe('Orders list configs', () => {
    it('covers every Orders data menu path', () => {
        expect(configs.map(({ path }) => path)).toEqual([
            'markets',
            'orders',
            'order_matches',
            'order_expires',
            'order_cancels',
            'order_edits',
        ]);
    });

    it.each(configs)('renders $path from its API schema', async (pageConfig) => {
        const fixture = schemaFixture(pageConfig.endpoint);
        const client = { read: vi.fn().mockResolvedValue(fixture) };

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path={pageConfig.path}
                client={client}
                pageConfig={pageConfig}
            />,
        );

        expect(screen.getByRole('heading', { name: pageConfig.title })).toBeTruthy();
        expect(await screen.findByRole('table')).toBeTruthy();
        const expectedLabels = pageConfig.columns.map(({ label }) => label);
        if (pageConfig.path !== 'markets') expectedLabels.push('View');
        expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(
            expectedLabels,
        );
        expect(client.read).toHaveBeenCalledWith(
            pageConfig.endpoint,
            { COIN: 'TBTC' },
            { query: { limit: 10 } },
        );
    });

    it("shows the market pair and its View link both open the market's detail page", async () => {
        renderPage('markets', {
            id: 1,
            tick1: 'XCHAIN',
            tick2: 'BTC',
            tick1_price: '2',
            tick1_ask: '3',
            tick1_bid: '1',
            tick2_24hr_volume: '100',
            tick1_24hr_change: '0.5',
        });

        await screen.findByRole('table');
        expect(screen.getAllByRole('columnheader', { name: 'Market' })).toHaveLength(1);
        expect(screen.getAllByRole('columnheader', { name: 'View' })).toHaveLength(1);
        expect(screen.getByRole('link', { name: 'XCHAIN/BTC' }).getAttribute('href')).toBe(
            '/TBTC/market/XCHAIN/BTC',
        );
        expect(screen.getByRole('link', { name: 'View' }).getAttribute('href')).toBe(
            '/TBTC/market/XCHAIN/BTC',
        );
    });

    it.each(configs.filter(({ path }) => path !== 'markets'))(
        'renders exactly one View column for $path',
        async (pageConfig) => {
            const client = { read: vi.fn().mockResolvedValue(schemaFixture(pageConfig.endpoint)) };

            render(
                <ListPage
                    coin="TBTC"
                    network="testnet"
                    path={pageConfig.path}
                    client={client}
                    pageConfig={pageConfig}
                />,
            );

            await screen.findByRole('table');
            expect(screen.getAllByRole('columnheader', { name: 'View' })).toHaveLength(1);
        },
    );

    it('renders native and ownership order legs without bogus token links', async () => {
        renderPage('orders', {
            action_index: '9',
            block_index: '8',
            timestamp: '2026-01-01T00:00:00Z',
            source: 'tb1qsource',
            give_tick: null,
            give_coin: 'BTC',
            give_amount: null,
            give_ownership: 1,
            get_tick: 'XCHAIN',
            get_coin: 'BTC',
            get_amount: '2',
            get_ownership: 0,
        });

        await screen.findByRole('table');
        expect(screen.getByText('BTC').closest('a')).toBeNull();
        expect(screen.getByText('Ownership')).toBeTruthy();
        expect(screen.getByRole('link', { name: 'XCHAIN' }).getAttribute('href')).toBe(
            '/TBTC/token/XCHAIN',
        );
    });

    it('links matched order legs on their own testnet chains', async () => {
        renderPage('order_matches', {
            action_index: '13',
            block_index: '10',
            timestamp: '2026-01-01T00:00:00Z',
            give_coin: 'BTC',
            give_action_index: '11',
            give_amount: '2',
            give_ownership: 0,
            get_coin: 'LTC',
            get_action_index: '12',
            get_amount: '3',
            get_ownership: 0,
            settlement_type: 'direct',
        });

        await screen.findByRole('table');
        expect(screen.getByRole('link', { name: 'BTC-11' }).getAttribute('href')).toBe(
            '/TBTC/action/11',
        );
        expect(screen.getByRole('link', { name: 'LTC-12' }).getAttribute('href')).toBe(
            '/TLTC/action/12',
        );
    });
});
