// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TransactionPage } from '../../src/pages/tx/TransactionPage.jsx';

const COIN = 'TBTC';
const HASH = 'aa11bb22';
const SOURCE = '1source';
const DESTINATION = '1destination';

function lifecycle(state, overrides = {}) {
    return {
        tx_hash: HASH,
        state,
        block_index: null,
        block_time: null,
        source: SOURCE,
        action: 'SEND',
        data: `SEND|0|XCHAIN|50000000|${DESTINATION}|memo`,
        first_seen: 1_700_000_000,
        pending: {
            credits: [{ address: DESTINATION, tick: 'XCHAIN', amount: '50000000' }],
            debits: [{ address: SOURCE, tick: 'XCHAIN', amount: '50000000' }],
        },
        indexer: { wait_clears_at: null },
        ...overrides,
    };
}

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

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe('pending transaction states', () => {
    it('renders unconfirmed source, action, decoded action, and first seen time', () => {
        render(<TransactionPage coin={COIN} data={{
            miss: false,
            lifecycle: lifecycle('unconfirmed'),
            network: {},
        }} />);

        expect(screen.getByText('Unconfirmed, waiting to be mined')).toBeTruthy();
        expect(screen.getByText('First seen')).toBeTruthy();
        expect(screen.getAllByText(SOURCE).length).toBeGreaterThan(0);
        expect(screen.getByText('SEND')).toBeTruthy();
        expect(screen.getByText(/SEND\|0\|XCHAIN\|50000000/)).toBeTruthy();
    });

    it('renders confirmed indexing status, block link, reason, and pending legs', () => {
        render(<TransactionPage coin={COIN} data={{
            miss: false,
            lifecycle: lifecycle('confirmed_indexing', { block_index: 123 }),
            network: {},
        }} />);

        const block = screen.getByRole('link', { name: '123' });
        expect(block.getAttribute('href')).toBe('/TBTC/block/123');
        const terms = screen.getAllByRole('term');
        const status = terms.find((term) => term.textContent === 'Status').nextElementSibling;
        const indexing = terms.find((term) => term.textContent === 'Indexing').nextElementSibling;
        expect(status.textContent).toBe('Confirmed in block 123, XChain indexing');
        expect(indexing.textContent).toBe('Usually done within about 6 minutes');
        expect(screen.getByRole('columnheader', { name: 'From' })).toBeTruthy();
        expect(screen.getByText('50,000,000 XCHAIN')).toBeTruthy();
        expect(screen.getAllByText('Pending')).toHaveLength(2);
    });

    it('shows the estimated clearing time on its own indexing row', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-18T00:00:00Z'));
        render(<TransactionPage coin={COIN} data={{
            miss: false,
            lifecycle: lifecycle('confirmed_indexing', {
                block_index: 123,
                indexer: { wait_clears_at: '2026-12-18T00:02:01Z' },
            }),
            network: {},
        }} />);

        const indexing = screen.getAllByRole('term')
            .find((term) => term.textContent === 'Indexing').nextElementSibling;
        expect(indexing.textContent).toBe('Clears in about 3 min');
    });

    it.each([
        ['the live 200 miss body', () => Promise.resolve({
            actions: [],
            network_fee: null,
            tx_data: null,
        })],
        ['a 404', () => Promise.reject(Object.assign(new Error('miss'), { status: 404 }))],
    ])('renders not found after %s falls back to an unknown tx_state', async (label, miss) => {
        const client = {
            read: vi.fn((endpoint) => {
                if (endpoint === 'transactionWithPrimaryAction') return miss();
                if (endpoint === 'txState') return Promise.resolve({ state: 'unknown' });
                throw new Error(`Unexpected read: ${endpoint}`);
            }),
            readNetwork: vi.fn(() => Promise.resolve({ network: { block: 123 } })),
        };
        render(<TransactionPage coin={COIN} id={HASH} client={client} />);

        expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeTruthy();
        expect(client.read).toHaveBeenCalledWith('txState', { COIN, HASH });
    });

    it('moves from unconfirmed to confirmed to indexed and keeps the last state on removal', async () => {
        const live = feedHarness();
        let current = lifecycle('unconfirmed');
        let indexed = false;
        const tx = {
            tx_hash: HASH,
            block_index: 123,
            timestamp: 1_700_000_100,
            source: SOURCE,
            actions: [{ action: 'SEND', action_index: 7, status: 'valid' }],
            primary_action: { action: 'SEND', action_index: 7, status: 'valid' },
        };
        const client = {
            read: vi.fn((endpoint) => {
                if (endpoint === 'transactionWithPrimaryAction') {
                    return indexed
                        ? Promise.resolve(tx)
                        : Promise.reject(Object.assign(new Error('miss'), { status: 404 }));
                }
                if (endpoint === 'txState') return Promise.resolve(current);
                throw new Error(`Unexpected read: ${endpoint}`);
            }),
            readNetwork: vi.fn(() => Promise.resolve({ network: { block: 123 } })),
        };

        render(<TransactionPage coin={COIN} id={HASH} client={client} liveFeed={live.feed} />);
        expect(await screen.findByText('Unconfirmed, waiting to be mined')).toBeTruthy();
        vi.useFakeTimers();

        current = lifecycle('confirmed_indexing', { block_index: 123 });
        live.emit({ type: 'TX_CONFIRMED', data: current });
        expect(screen.getByText(/XChain indexing/)).toBeTruthy();

        live.emit({ type: 'MEMPOOL_REMOVED', data: { tx_hash: HASH } });
        expect(screen.getByText(/XChain indexing/)).toBeTruthy();

        indexed = true;
        current = lifecycle('indexed', { block_index: 123 });
        live.emit({ type: 'TX_INDEXED', data: { tx_hash: HASH } });
        await act(async () => {
            vi.advanceTimersByTime(1_000);
            await Promise.resolve();
            await Promise.resolve();
        });
        expect(screen.getByText('1 confirmations')).toBeTruthy();
        expect(screen.queryByText(/XChain indexing/)).toBeNull();
    });
});
