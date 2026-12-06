// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Send, Users } from 'lucide-react';

import { DataTable } from '../../src/parts/DataTable.jsx';
import { chainDescriptor } from '../../src/shell/SearchResults.jsx';
import { ListPage, tableColumns } from '../../src/templates/ListPage.jsx';
import { configs as historyConfigs } from '../../src/templates/lists/history.js';
import { configs as validatorConfigs } from '../../src/templates/lists/validators.js';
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
        expect(LIST_CONFIGS.map(({ path }) => path)).toContain('history');
        expect(listConfig('history')).toBe(historyConfigs[0]);
        expect(listConfig('history')).toMatchObject({
            endpoint: 'history',
            title: 'History',
            columns: [
                { label: 'Block', key: 'block_index', render: expect.any(Function) },
                { label: 'Time', key: 'timestamp', render: expect.any(Function) },
                { label: 'Action', key: 'action', render: expect.any(Function) },
                { label: 'Details', key: 'details', render: expect.any(Function) },
            ],
        });
    });
});

describe('ListPage', () => {
    it('marks only the validators Block cell with the selected chain', async () => {
        const descriptor = chainDescriptor('TBTC');
        const client = {
            read: vi.fn().mockResolvedValue({
                data: [{
                    block_index: '123',
                    timestamp: '1795834344',
                    source: 'tb1qvalidator',
                    signing_pubkey: '02abc',
                    version: '1',
                    amount: '1000',
                    hub_addr: 'hub1validator',
                    hub_chains: 'BTC',
                    hub_status: 'registered',
                }],
                total: 1,
            }),
        };
        const pageConfig = validatorConfigs.find(({ path }) => path === 'validators');

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path="validators"
                client={client}
                pageConfig={pageConfig}
            />,
        );

        await screen.findByRole('table');
        const cells = screen.getAllByRole('cell');
        expect(within(cells[0]).getByRole('img', { name: descriptor.displayName })).toBeTruthy();
        cells.slice(1).forEach((cell) => {
            expect(within(cell).queryByRole('img', { name: descriptor.displayName })).toBeNull();
        });
    });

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

    it('passes a render-function column through with the list context', async () => {
        const meta = { cursor: 'next' };
        const renderColumn = vi.fn((row, _index, context) => (
            `${row.value} on ${context.coin}`
        ));
        const column = { label: 'Value', key: 'value', width: '12rem', render: renderColumn };
        const pageConfig = {
            path: 'custom',
            endpoint: 'custom',
            title: 'Custom',
            columns: [column],
        };
        const client = {
            read: vi.fn().mockResolvedValue({ data: [{ value: 'Row' }], total: 1, meta }),
        };

        expect(tableColumns([column])[0]).toBe(column);
        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path="custom"
                client={client}
                pageConfig={pageConfig}
            />,
        );

        expect(await screen.findByRole('cell', { name: 'Row on TBTC' })).toBeTruthy();
        expect(renderColumn).toHaveBeenCalledWith(
            { value: 'Row' },
            0,
            { coin: 'TBTC', list: 'custom', meta },
        );
    });

    it('renders History SEND details with its token link and full address', async () => {
        const destination = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';
        const client = {
            read: vi.fn().mockResolvedValue({
                data: [{
                    action: 'SEND',
                    action_index: '567',
                    block_index: '163736',
                    timestamp: '1795834344',
                    details: { tick: 'XCHAIN', amount: '5', destination },
                }],
                total: 1,
            }),
        };

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path="history"
                client={client}
                pageConfig={listConfig('history')}
            />,
        );

        const details = await screen.findByTitle(`5 XCHAIN to ${destination}`);
        expect(details.getAttribute('title')).toBe(`5 XCHAIN to ${destination}`);
        const tokenLink = within(details).getByRole('link', { name: 'XCHAIN' });
        expect(tokenLink.getAttribute('href')).toBe('/TBTC/token/XCHAIN');
        expect(tokenLink.previousSibling.textContent).toBe('5 ');
        expect(within(details).getByRole('link', { name: destination }).getAttribute('href'))
            .toBe(`/TBTC/address/${destination}`);
    });
});

describe('tableColumns chain marks', () => {
    it('marks an explicitly linked Snapshot Block column before the Block label fallback', () => {
        const descriptor = chainDescriptor('TBTC');
        const columns = [
            { label: 'Block', field: 'fallback_block' },
            { label: 'Snapshot Block', field: 'snapshot_block', link: 'block' },
        ];

        render(
            <DataTable
                columns={tableColumns(columns, { markChain: true })}
                rows={[{ fallback_block: '11', snapshot_block: '22' }]}
                context={{ coin: 'TBTC' }}
            />,
        );

        const cells = screen.getAllByRole('cell');
        expect(within(cells[0]).queryByRole('img', { name: descriptor.displayName })).toBeNull();
        expect(within(cells[1]).getByRole('img', { name: descriptor.displayName })).toBeTruthy();
    });

    it('falls back to the first column labelled Block', () => {
        const descriptor = chainDescriptor('TBTC');
        const columns = [
            { label: 'Name', field: 'name' },
            { label: 'Block', field: 'created_block' },
            { label: 'Block', field: 'updated_block' },
        ];

        render(
            <DataTable
                columns={tableColumns(columns, { markChain: true })}
                rows={[{ name: 'Entry', created_block: '55', updated_block: '66' }]}
                context={{ coin: 'TBTC' }}
            />,
        );

        const cells = screen.getAllByRole('cell');
        expect(within(cells[0]).queryByRole('img')).toBeNull();
        expect(within(cells[1]).getByRole('img', { name: descriptor.displayName })).toBeTruthy();
        expect(within(cells[2]).queryByRole('img')).toBeNull();
    });

    it('marks no column when enabled without a block candidate', () => {
        render(
            <DataTable
                columns={tableColumns([{
                    label: 'Height', field: 'height', link: 'transaction',
                }], { markChain: true })}
                rows={[{ height: '77' }]}
                context={{ coin: 'TBTC' }}
            />,
        );

        expect(within(screen.getByRole('cell')).queryByRole('img')).toBeNull();
    });

    it('does not mark a chain when called with no options', () => {
        render(
            <DataTable
                columns={tableColumns([{
                    label: 'Block', field: 'block_index', link: 'block',
                }])}
                rows={[{ block_index: '33' }]}
                context={{ coin: 'TBTC' }}
            />,
        );

        expect(within(screen.getByRole('cell')).queryByRole('img')).toBeNull();
    });

    it('keeps a multi-chain row badge and links scoped to its own coin', () => {
        const descriptor = chainDescriptor('TDOGE');
        const columns = [
            { label: 'Block', field: 'block_index', link: 'block' },
            { label: 'Source', field: 'source', link: 'address' },
        ];

        render(
            <DataTable
                columns={tableColumns(columns, { multiChain: true })}
                rows={[{ coin: 'TDOGE', block_index: '44', source: 'Dsource' }]}
                context={{ coin: 'TBTC' }}
            />,
        );

        expect(screen.getByRole('img', { name: descriptor.displayName })).toBeTruthy();
        expect(screen.getByRole('link', { name: '44' }).getAttribute('href'))
            .toBe('/TDOGE/block/44');
        expect(screen.getByRole('link', { name: 'Dsource' }).getAttribute('href'))
            .toBe('/TDOGE/address/Dsource');
    });
});
