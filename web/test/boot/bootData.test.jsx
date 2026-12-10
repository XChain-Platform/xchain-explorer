// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createApiClient } from '../../src/api/client.js';
import { startInitialRouteData } from '../../src/shell/bootData.js';
import { DetailPage } from '../../src/templates/DetailPage.jsx';
import { startDefaultTabPrefetch, startDetailHeaderRead } from '../../src/templates/detailReads.js';
import { ListPage } from '../../src/templates/ListPage.jsx';
import { readListPage } from '../../src/templates/listReads.js';

const LIST_CONFIG = {
    path: 'blocks',
    endpoint: 'blocks',
    title: 'Blocks',
    columns: [{ label: 'Block', field: 'block_index' }],
};

const DETAIL_CONFIG = {
    type: 'fixture',
    endpoint: 'block',
    params: (query) => ({ QUERY: query }),
    header: (data) => ({ title: data.title, left: [], right: [] }),
    tabs: [{
        key: 'history',
        label: 'History',
        endpoint: 'blockHistory',
        columns: [{
            key: 'action_index',
            label: 'Action',
            render: (row) => row.action_index,
        }],
    }],
};

function response(status, body) {
    return {
        status,
        ok: status >= 200 && status < 300,
        headers: new Headers(),
        json: vi.fn().mockResolvedValue(body),
    };
}

function deferred() {
    let resolve;
    const promise = new Promise((accept) => { resolve = accept; });
    return { promise, resolve };
}

afterEach(() => {
    cleanup();
    localStorage.clear();
});

describe('boot route data', () => {
    it('plans production list, detail, and home request shapes', async () => {
        const prefetch = vi.fn(async (endpoint) => {
            if (endpoint === 'home') {
                return {
                    network: {},
                    blocks: { total: 0, data: [] },
                    history: { data: [] },
                    actionsTotal: 0,
                    actions: { data: [] },
                };
            }
            return { total: 0, data: [] };
        });
        const client = { prefetch };

        await startInitialRouteData(client, {
            kind: 'page', page: 'list', path: 'blocks', coin: 'TBTC', network: 'testnet',
        }, localStorage);
        expect(prefetch).toHaveBeenCalledWith(
            'blocks',
            { COIN: 'TBTC' },
            { query: { limit: 10 } },
        );

        prefetch.mockClear();
        await startInitialRouteData(client, {
            kind: 'page', page: 'detail', type: 'block', query: '123', coin: 'TBTC',
        }, localStorage);
        expect(prefetch).toHaveBeenCalledWith('block', { COIN: 'TBTC', QUERY: '123' });
        expect(prefetch).toHaveBeenCalledWith(
            'blockHistory',
            { COIN: 'TBTC', QUERY: '123' },
            { query: { limit: 10 } },
        );

        prefetch.mockClear();
        await startInitialRouteData(client, {
            kind: 'page', page: 'home', network: 'testnet',
        }, localStorage);
        expect(prefetch.mock.calls.filter(([endpoint]) => endpoint === 'home')).toHaveLength(3);
        expect(prefetch).toHaveBeenCalledWith('token', { COIN: 'TBTC', QUERY: 'XCHAIN' });
    });

    it('lets a mounted list page reuse the pending boot read', async () => {
        const request = deferred();
        const fetch = vi.fn(() => request.promise);
        const client = createApiClient({ fetch, sleep: async () => {} });
        const bootRead = readListPage({
            client,
            coin: 'TBTC',
            coins: [],
            pageConfig: LIST_CONFIG,
            page: 1,
            rowsPerPage: 10,
            read: client.prefetch,
        });

        render(
            <StrictMode>
                <ListPage
                    coin="TBTC"
                    network="testnet"
                    pageConfig={LIST_CONFIG}
                    client={client}
                />
            </StrictMode>,
        );
        expect(fetch).toHaveBeenCalledOnce();

        request.resolve(response(200, { total: 1, data: [{ block_index: 123 }] }));
        await bootRead;
        expect(await screen.findByText('123')).toBeTruthy();
        expect(fetch).toHaveBeenCalledOnce();
    });

    it('lets a detail header and default tab reuse both boot reads', async () => {
        const header = deferred();
        const tab = deferred();
        const fetch = vi.fn((target) => (
            target.includes('/history/') ? tab.promise : header.promise
        ));
        const client = createApiClient({ fetch, sleep: async () => {} });
        const params = { COIN: 'TBTC', QUERY: '123' };
        const headerRead = startDetailHeaderRead(
            client,
            DETAIL_CONFIG,
            params,
            client.prefetch,
        );
        const tabRead = startDefaultTabPrefetch(
            client,
            DETAIL_CONFIG,
            params,
            client.prefetch,
        ).request;

        render(
            <StrictMode>
                <DetailPage
                    coin="TBTC"
                    type="fixture"
                    query="123"
                    pageConfig={DETAIL_CONFIG}
                    client={client}
                />
            </StrictMode>,
        );
        expect(fetch).toHaveBeenCalledTimes(2);

        header.resolve(response(200, { title: 'Block 123' }));
        tab.resolve(response(200, { total: 1, data: [{ action_index: 7 }] }));
        await Promise.all([headerRead, tabRead]);
        expect(await screen.findByRole('heading', { name: 'Block 123' })).toBeTruthy();
        expect(await screen.findByText('7')).toBeTruthy();
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('drops a rejected boot read so the mounted page retries normally', async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(response(400, { error: 'boot failed' }))
            .mockResolvedValueOnce(response(200, { total: 1, data: [{ block_index: 456 }] }));
        const client = createApiClient({ fetch, sleep: async () => {} });
        const bootRead = readListPage({
            client,
            coin: 'TBTC',
            coins: [],
            pageConfig: LIST_CONFIG,
            page: 1,
            rowsPerPage: 10,
            read: client.prefetch,
        });

        await expect(bootRead).rejects.toThrow('Request failed with status 400');
        render(
            <StrictMode>
                <ListPage
                    coin="TBTC"
                    network="testnet"
                    pageConfig={LIST_CONFIG}
                    client={client}
                />
            </StrictMode>,
        );

        expect(await screen.findByText('456')).toBeTruthy();
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('does not start data for a route without a boot-readable plan', async () => {
        const client = { prefetch: vi.fn() };

        expect(startInitialRouteData(
            client,
            { kind: 'page', page: 'search', network: 'testnet', query: 'x' },
            localStorage,
        )).toBeNull();
        await waitFor(() => expect(client.prefetch).not.toHaveBeenCalled());
    });

    it('does not guess a default tab that depends on the mounted record', () => {
        const client = { read: vi.fn(), prefetch: vi.fn() };
        const config = { ...DETAIL_CONFIG, defaultTab: () => 'history' };

        expect(startDefaultTabPrefetch(
            client,
            config,
            { COIN: 'TBTC', QUERY: '123' },
            client.prefetch,
        )).toBeNull();
        expect(client.prefetch).not.toHaveBeenCalled();
    });
});
