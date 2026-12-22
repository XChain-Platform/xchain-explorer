// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AddressPage } from '../../src/pages/address/AddressPage.jsx';
import { ComposedPage, composedConfig } from '../../src/templates/composed.js';

const ADDRESS = '1watched';
const HASH = 'aa11bb22';

function feedHarness() {
    let handler = null;
    return {
        feed: { subscribe: vi.fn((coin, channel, entityId, next) => {
            handler = next;
            return () => {};
        }) },
        emit(frame) {
            act(() => handler(frame));
        },
    };
}

function pendingResponse() {
    return {
        data: [{
            tx_hash: HASH,
            block_index: 123,
            block_time: 1_700_000_100,
            source: ADDRESS,
            action: 'SEND',
            data: 'SEND|0|XCHAIN|50000000|1destination|memo',
            pending: {
                credits: [{ address: '1destination', tick: 'XCHAIN', amount: '50000000' }],
                debits: [{ address: ADDRESS, tick: 'XCHAIN', amount: '50000000' }],
            },
        }],
        total: 1,
        totals: [{ tick: 'XCHAIN', credit: '0', debit: '50000000' }],
    };
}

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe('pending lists', () => {
    it.each([1, 50])('uses two fixed reads per poll for %i pending rows', async (rowCount) => {
        vi.useFakeTimers();
        const pending = {
            ...pendingResponse(),
            data: Array.from({ length: rowCount }, (_, index) => ({
                ...pendingResponse().data[0],
                tx_hash: `${HASH}-${index}`,
            })),
            total: rowCount,
        };
        const client = { read: vi.fn((endpoint) => Promise.resolve(
            endpoint === 'pending' ? pending : { data: [], total: 0 },
        )) };
        render(
            <ComposedPage
                client={client}
                coin="TBTC"
                network="testnet"
                path="mempool"
                pageConfig={composedConfig('mempool')}
            />,
        );
        await act(async () => {
            await Promise.resolve();
            await Promise.resolve();
        });
        expect(screen.getByRole('table')).toBeTruthy();
        const expectedReads = [
            ['mempool', { COIN: 'TBTC' }, { query: { limit: 25 } }],
            ['pending', { COIN: 'TBTC' }],
        ];
        expect(client.read.mock.calls).toEqual(expectedReads);

        await act(async () => vi.advanceTimersByTimeAsync(5_000));
        await act(async () => {
            await Promise.resolve();
            await Promise.resolve();
        });
        expect(client.read.mock.calls).toEqual([...expectedReads, ...expectedReads]);
    });

    it('keeps the live columns and puts a full confirmed block link above unconfirmed rows', async () => {
        const client = { read: vi.fn((endpoint) => Promise.resolve(
            endpoint === 'pending'
                ? {
                    ...pendingResponse(),
                    data: [{ ...pendingResponse().data[0], block_index: 9_999_999 }],
                }
                : { data: [{ tx_hash: 'cc33', first_seen: 1_700_000_000, action: 'SEND' }], total: 1 },
        )) };
        render(
            <ComposedPage
                client={client}
                coin="TBTC"
                network="testnet"
                path="mempool"
                pageConfig={composedConfig('mempool')}
            />,
        );

        const rows = await screen.findAllByRole('row');
        expect(screen.getByRole('heading', { name: 'Unconfirmed Actions' })).toBeTruthy();
        expect(screen.getAllByText('Unconfirmed Actions')).toHaveLength(2);
        expect(screen.getByText(/Unconfirmed actions read from this coin's mempool before indexer validation\.$/))
            .toBeTruthy();
        expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
            'Status',
            'Time',
            'Action',
            'Source',
            'Payload',
            'Transaction',
        ]);
        expect(within(rows[1]).getByRole('link', { name: 'Block 9,999,999' }).getAttribute('href'))
            .toBe('/TBTC/block/9999999');
        expect(within(rows[1]).getByText(HASH)).toBeTruthy();
        expect(within(rows[1]).queryByRole('link', { name: 'View transaction' })).toBeNull();
        expect(within(rows[2]).getByText('Unconfirmed')).toBeTruthy();
        expect(rows[1].querySelector('br')).toBeNull();
    });

    it('shows an address pending amount and removes it after TX_INDEXED rereads pending', async () => {
        const live = feedHarness();
        let pending = pendingResponse();
        const client = {
            read: vi.fn((endpoint) => {
                if (endpoint === 'address') return Promise.resolve({ balances: {} });
                if (endpoint === 'addressBalances') {
                    return Promise.resolve({
                        data: [{ tick: 'XCHAIN', amount: '100000000', coin_price: '0', decimals: 8 }],
                        total: 1,
                    });
                }
                if (endpoint === 'addressPending') return Promise.resolve(pending);
                if (endpoint === 'addressHistory') return Promise.resolve({ data: [], total: 0 });
                throw new Error(`Unexpected read: ${endpoint}`);
            }),
            readNetwork: vi.fn(() => Promise.resolve({ coin: { name: 'Bitcoin' } })),
            readCount: vi.fn(() => Promise.resolve({ data: [], total: 0 })),
        };
        render(<AddressPage
            coin="TBTC"
            id={ADDRESS}
            client={client}
            liveFeed={live.feed}
        />);

        expect(await screen.findByText('(-50,000,000 pending)')).toBeTruthy();
        fireEvent.click(screen.getByRole('tab', { name: 'History' }));
        expect(await screen.findByText(/Confirmed in block/)).toBeTruthy();
        expect(screen.getByRole('link', { name: 'View transaction' }).getAttribute('href'))
            .toBe(`/TBTC/tx/${HASH}`);

        pending = { data: [], total: 0, totals: [] };
        live.emit({ type: 'TX_INDEXED', data: { tx_hash: HASH, source: ADDRESS } });
        await waitFor(() => {
            expect(screen.queryByText('(-50,000,000 pending)')).toBeNull();
        });
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'addressPending'))
            .toHaveLength(2);
    });

    it('clears an address pending amount on a disconnected poll', async () => {
        vi.useFakeTimers();
        let pending = pendingResponse();
        const client = {
            read: vi.fn((endpoint) => {
                if (endpoint === 'address') return Promise.resolve({ balances: {} });
                if (endpoint === 'addressBalances') {
                    return Promise.resolve({
                        data: [{ tick: 'XCHAIN', amount: '100000000', coin_price: '0', decimals: 8 }],
                        total: 1,
                    });
                }
                if (endpoint === 'addressPending') return Promise.resolve(pending);
                if (endpoint === 'addressHistory') return Promise.resolve({ data: [], total: 0 });
                throw new Error(`Unexpected read: ${endpoint}`);
            }),
            readNetwork: vi.fn(() => Promise.resolve({ coin: { name: 'Bitcoin' } })),
            readCount: vi.fn(() => Promise.resolve({ data: [], total: 0 })),
        };
        render(<AddressPage coin="TBTC" id={ADDRESS} client={client} />);
        await act(async () => {
            await Promise.resolve();
            await Promise.resolve();
            await Promise.resolve();
        });
        expect(screen.getByText('(-50,000,000 pending)')).toBeTruthy();

        pending = { data: [], total: 0, totals: [] };
        await act(async () => vi.advanceTimersByTimeAsync(5_000));
        await act(async () => {
            await Promise.resolve();
            await Promise.resolve();
        });
        expect(screen.queryByText('(-50,000,000 pending)')).toBeNull();
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'addressPending'))
            .toHaveLength(2);
    });
});
