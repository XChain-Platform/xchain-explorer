// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Send, Users } from 'lucide-react';

import { ListPage } from '../../src/templates/ListPage.jsx';
import {
    LIST_CONFIGS,
    listConfig,
    listConfigs,
} from '../../src/templates/listRegistry.js';
import { schemaFixture } from '../helpers/schemaFixture.js';

const moduleWithTwoConfigs = {
    configs: [
        {
            path: 'sends',
            endpoint: 'sends',
            icon: Send,
            title: 'Sends',
            columns: [
                { label: 'Action', field: 'action_index', format: 'int', link: 'action', numeric: true },
                { label: 'Source', field: 'source', link: 'address' },
            ],
        },
        {
            path: 'addresses',
            endpoint: 'addresses',
            icon: Users,
            title: 'Addresses',
            columns: [{ label: 'Address', field: 'address', link: 'address' }],
        },
    ],
};

const configs = listConfigs({ './lists/test.js': moduleWithTwoConfigs });

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('list registry', () => {
    it('eagerly flattens named config arrays from list modules', () => {
        expect(configs.map(({ path }) => path)).toEqual(['sends', 'addresses']);
        expect(listConfig('addresses', configs)).toBe(moduleWithTwoConfigs.configs[1]);
        expect(listConfig('missing', configs)).toBeNull();
    });

    it('loads the production History config from its list module', () => {
        expect(LIST_CONFIGS.map(({ path }) => path)).toEqual(['history']);
        expect(listConfig('history')).toMatchObject({
            endpoint: 'history',
            title: 'History',
            columns: [
                { label: 'Block', field: 'block_index' },
                { label: 'Time', field: 'timestamp' },
                { label: 'Action', field: 'action' },
                { label: 'Details', field: 'action_index' },
            ],
        });
    });
});

describe('ListPage', () => {
    it('renders the shared ruled panel and pages with the rows preference', async () => {
        window.localStorage.setItem('xchain-explorer.pref.rows', '50');
        const fixture = schemaFixture('sends');
        const client = {
            read: vi.fn((_endpoint, _params, options) => Promise.resolve({
                ...fixture,
                total: 51,
                data: [{ action_index: String(options.query.page ?? 1), source: 'tb1qfixture' }],
            })),
        };

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path="sends"
                client={client}
                pageConfig={listConfig('sends', configs)}
            />,
        );

        expect(screen.getByRole('heading', { name: 'Sends' })).toBeTruthy();
        expect(screen.getByText('Bitcoin (TBTC) · Testnet')).toBeTruthy();
        await screen.findAllByText('51 results');
        expect(screen.getAllByRole('navigation', { name: 'List pages' })).toHaveLength(2);
        expect(screen.getByRole('tabpanel').className).toMatch(/listPanel/);
        expect(screen.getByRole('link', { name: '1' }).getAttribute('href')).toBe('/TBTC/action/1');
        expect(client.read).toHaveBeenNthCalledWith(
            1,
            'sends',
            { COIN: 'TBTC' },
            { query: { limit: 50 } },
        );

        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        await waitFor(() => expect(client.read).toHaveBeenNthCalledWith(
            2,
            'sends',
            { COIN: 'TBTC' },
            { query: { limit: 50, page: 2 } },
        ));
        expect(screen.getAllByText('Page 2 of 2')).toHaveLength(2);
    });

    it('renders the shared empty state for an empty response', async () => {
        const client = { read: vi.fn().mockResolvedValue({ total: 0, data: [] }) };

        render(
            <ListPage
                coin="TDOGE"
                network="testnet"
                path="addresses"
                client={client}
                pageConfig={listConfig('addresses', configs)}
            />,
        );

        expect(await screen.findByRole('heading', { name: 'No addresses' })).toBeTruthy();
        expect(screen.queryByRole('table')).toBeNull();
    });
});
