// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DetailPage } from '../../src/templates/DetailPage.jsx';

afterEach(cleanup);

function config(overrides = {}) {
    return {
        type: 'thing',
        endpoint: 'thing',
        params: (query) => ({ QUERY: query }),
        header: (data) => ({ title: data.title }),
        tabs: [],
        ...overrides,
    };
}

function renderDetail(pageConfig, client) {
    return render(
        <DetailPage
            coin="TBTC"
            query="fixture"
            client={client}
            pageConfig={pageConfig}
        />,
    );
}

describe('DetailPage hooks', () => {
    it('renders a custom header with the record, coin, and client', async () => {
        const record = { title: 'Fallback title', value: 'Custom value' };
        const client = { read: vi.fn(() => Promise.resolve(record)) };
        const CustomHeader = vi.fn(({ data, coin, client: headerClient }) => (
            <div>
                Custom header: {data.value}, {coin}, {headerClient === client ? 'same client' : ''}
            </div>
        ));
        const pageConfig = config({ headerComponent: CustomHeader });

        renderDetail(pageConfig, client);

        expect(await screen.findByText('Custom header: Custom value, TBTC, same client')).toBeTruthy();
        expect(CustomHeader.mock.calls[0][0]).toEqual({
            data: record,
            coin: 'TBTC',
            client,
            onVerify: expect.any(Function),
            onReload: expect.any(Function),
        });
        expect(screen.queryByRole('heading', { name: 'Fallback title' })).toBeNull();
    });

    it('renders DetailHeader when no custom header component is configured', async () => {
        const client = {
            read: vi.fn(() => Promise.resolve({ title: 'Shared header title' })),
        };

        renderDetail(config(), client);

        expect(await screen.findByRole('heading', { name: 'Shared header title' })).toBeTruthy();
    });

    it('passes the coin to the header builder as its second argument', async () => {
        const record = { title: 'Coin-aware header' };
        const header = vi.fn((data) => ({ title: data.title }));
        const client = { read: vi.fn(() => Promise.resolve(record)) };

        renderDetail(config({ header }), client);

        expect(await screen.findByRole('heading', { name: 'Coin-aware header' })).toBeTruthy();
        expect(header).toHaveBeenCalledWith(record, 'TBTC');
    });

    it('passes the loaded record to functional tab params and reads with its result', async () => {
        const record = { title: 'Record-aware tab', owner: 'owner-7' };
        const tabParams = vi.fn((params, data) => ({
            COIN: params.COIN,
            OWNER: data.owner,
        }));
        const client = {
            read: vi.fn((endpoint) => Promise.resolve(endpoint === 'thing'
                ? record
                : { total: 0, data: [] })),
        };
        const pageConfig = config({
            tabs: [{
                key: 'records',
                label: 'Records',
                endpoint: 'thingRows',
                params: tabParams,
                columns: [],
            }],
        });

        renderDetail(pageConfig, client);

        await waitFor(() => {
            expect(client.read).toHaveBeenCalledWith(
                'thingRows',
                { COIN: 'TBTC', OWNER: 'owner-7' },
                { query: { limit: 10 } },
            );
        });
        expect(tabParams).toHaveBeenCalledWith(
            { COIN: 'TBTC', QUERY: 'fixture' },
            record,
        );
    });
});
