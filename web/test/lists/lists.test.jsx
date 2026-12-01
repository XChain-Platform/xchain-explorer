// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ListTab } from '../../src/lists/ListTab.jsx';
import { ADDRESS_COLUMNS, TOKEN_COLUMNS } from '../../src/lists/columns.js';
import { useTabCounts } from '../../src/lists/useTabCounts.js';

afterEach(cleanup);

const params = { COIN: 'TBTC', QUERY: 'XCHAIN', TICK: 'XCHAIN' };

function CountsHarness({ client }) {
    const state = useTabCounts({
        client,
        subjectKey: 'token:TBTC:XCHAIN',
        params,
        visible: [
            { key: 'history', endpoint: 'tokenHistory' },
            { key: 'holders', endpoint: 'tokenHolders' },
        ],
        more: [
            { key: 'bridge-transfers', endpoint: 'tokenBridgeTransfers', unpaged: true },
        ],
    });
    return (
        <>
            <output>{JSON.stringify(state.counts)}</output>
            <output data-testid="bridge">{JSON.stringify(state.responses['bridge-transfers'])}</output>
            <button type="button" onClick={state.onMoreOpen}>More</button>
        </>
    );
}

describe('useTabCounts', () => {
    it('reads visible totals on load and More only once', async () => {
        const client = {
            readCount: vi.fn()
                .mockResolvedValueOnce({ total: 7 })
                .mockResolvedValueOnce({ total: 3 }),
            read: vi.fn().mockResolvedValue([{ index: 1 }, { index: 2 }]),
        };
        render(<CountsHarness client={client} />);

        await waitFor(() => expect(screen.getByText(/"history":7/)).toBeTruthy());
        expect(client.readCount).toHaveBeenCalledTimes(2);
        expect(client.readCount).toHaveBeenCalledWith('tokenHistory', params, undefined);
        expect(client.read).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'More' }));
        await waitFor(() => expect(screen.getByText(/"bridge-transfers":2/)).toBeTruthy());
        expect(client.read).toHaveBeenCalledWith(
            'tokenBridgeTransfers',
            params,
            { cacheMs: 60_000 },
        );
        expect(screen.getByTestId('bridge').textContent).toContain('"index":1');

        fireEvent.click(screen.getByRole('button', { name: 'More' }));
        expect(client.read).toHaveBeenCalledTimes(1);
    });

    it('keeps one failed count from blocking successful counts', async () => {
        const client = {
            readCount: vi.fn((endpoint) => endpoint === 'tokenHistory'
                ? Promise.reject(new Error('offline'))
                : Promise.resolve({ total: 4 })),
            read: vi.fn(),
        };
        render(<CountsHarness client={client} />);
        await waitFor(() => expect(screen.getByText(/"holders":4/)).toBeTruthy());
        expect(screen.getByText(/"holders":4/).textContent).not.toContain('history');
    });
});

describe('ListTab', () => {
    it('shows the kit empty state without rereading a known zero list', () => {
        const client = { read: vi.fn() };
        render(
            <ListTab
                client={client}
                subject="token"
                params={params}
                count={0}
                tab={{ key: 'holders', label: 'Holders', endpoint: 'tokenHolders' }}
            />,
        );
        expect(screen.getByText('0 records')).toBeTruthy();
        expect(screen.getByRole('status').getAttribute('data-xc-empty-state')).toBe('');
        expect(client.read).not.toHaveBeenCalled();
    });

    it('reads 25 rows, reports the total, and pages', async () => {
        const first = { total: 26, data: [['A', '1', '1%', '$1']] };
        const second = { total: 26, data: [['B', '2', '2%', '$2']] };
        const client = { read: vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second) };
        render(
            <ListTab
                client={client}
                subject="token"
                params={params}
                tab={{ key: 'holders', label: 'Holders', endpoint: 'tokenHolders' }}
            />,
        );

        await screen.findByText('A');
        expect(client.read).toHaveBeenNthCalledWith(1, 'tokenHolders', params, { query: { limit: 25 } });
        expect(screen.getByText('26 records')).toBeTruthy();
        expect(screen.getByRole('columnheader', { name: 'Estimated Value' })).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
        await screen.findByText('B');
        expect(client.read).toHaveBeenNthCalledWith(
            2,
            'tokenHolders',
            params,
            { query: { limit: 25, page: 2 } },
        );
        expect(screen.getByText('Page 2 of 2')).toBeTruthy();
    });

    it('reuses an unpaged Bridge transfers response', () => {
        const client = { read: vi.fn() };
        render(
            <ListTab
                client={client}
                subject="token"
                params={params}
                count={1}
                response={[[100, 'now', 'SEND', 'bridged']]}
                tab={{
                    key: 'bridge-transfers',
                    label: 'Bridge transfers',
                    endpoint: 'tokenBridgeTransfers',
                    unpaged: true,
                }}
            />,
        );
        expect(screen.getByText('1 record')).toBeTruthy();
        expect(screen.getByText('bridged')).toBeTruthy();
        expect(client.read).not.toHaveBeenCalled();
        expect(screen.queryByRole('navigation', { name: 'List pages' })).toBeNull();
    });
});

describe('column registries', () => {
    it('cover every token and address data tab', () => {
        expect(Object.keys(TOKEN_COLUMNS)).toHaveLength(23);
        expect(Object.keys(ADDRESS_COLUMNS)).toHaveLength(33);
        expect(TOKEN_COLUMNS.markets.map(({ label }) => label)).toEqual([
            'Market', 'Last Price', 'Ask', 'Bid', '24h Volume', '24h Change',
        ]);
        expect(TOKEN_COLUMNS.subtokens.map(({ label }) => label)).toEqual([
            'Block', 'Time', 'Token', 'Total Supply', 'Max Supply', 'Max Mint', 'Locks',
        ]);
        expect(ADDRESS_COLUMNS.balances.map(({ label }) => label)).toEqual([
            'Token', 'Amount', 'Percentage of Supply', 'Estimated Value',
        ]);
    });
});
