// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react';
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

function feedHarness(initialState = 'disconnected') {
    let handler = null;
    let snapshot = Object.freeze({ [COIN]: initialState });
    const listeners = new Set();
    return {
        feed: {
            subscribe: vi.fn((coin, channel, entityId, next) => {
                handler = next;
                return () => {};
            }),
            connectionState: {
                subscribe(next) {
                    listeners.add(next);
                    return () => listeners.delete(next);
                },
                getSnapshot: () => snapshot,
                getServerSnapshot: () => snapshot,
            },
        },
        emit(frame) {
            act(() => handler(frame));
        },
        setConnection(state) {
            act(() => {
                snapshot = Object.freeze({ [COIN]: state });
                for (const listener of listeners) listener();
            });
        },
    };
}

function indexedTx() {
    return {
        tx_hash: HASH,
        block_index: 123,
        timestamp: 1_700_000_100,
        source: SOURCE,
        actions: [{ action: 'SEND', action_index: 7, status: 'valid' }],
        primary_action: { action: 'SEND', action_index: 7, status: 'valid' },
    };
}

async function flushReads() {
    await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
    });
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe('pending transaction states', () => {
    it('summarizes and pages a 570-recipient SEND, shortens its payload, then opens indexed', async () => {
        const count = 570;
        const credits = Array.from({ length: count }, (_, index) => ({
            address: `recipient-${String(index).padStart(3, '0')}`,
            tick: 'TOK',
            amount: '1',
        }));
        const debits = credits.map(() => ({ address: SOURCE, tick: 'TOK', amount: '1' }));
        const payload = `SEND|1|TOK|${credits.map((leg) => `${leg.amount}|${leg.address}`).join('|')}|${'m'.repeat(300_000)}`;
        const live = feedHarness();
        let indexed = false;
        let currentLifecycle = lifecycle('unconfirmed', {
            data: payload,
            pending: { credits, debits },
        });
        const client = {
            read: vi.fn((endpoint) => {
                if (endpoint === 'transactionWithPrimaryAction') {
                    return indexed
                        ? Promise.resolve(indexedTx())
                        : Promise.reject(Object.assign(new Error('miss'), { status: 404 }));
                }
                if (endpoint === 'txState') {
                    return Promise.resolve(currentLifecycle);
                }
                throw new Error(`Unexpected read: ${endpoint}`);
            }),
            readNetwork: vi.fn(() => Promise.resolve({ network: { block: 123 } })),
        };

        render(<TransactionPage coin={COIN} id={HASH} client={client} liveFeed={live.feed} />);

        const recipients = await screen.findByText('Recipients', { selector: 'dt' });
        expect(recipients.nextElementSibling.textContent).toBe('570');
        expect(screen.getByText('Total sent', { selector: 'dt' }).nextElementSibling.textContent).toContain('570');
        expect(screen.getAllByText('Page 1 of 57')).toHaveLength(2);
        let partyTable = screen.getByRole('table');
        expect(within(partyTable).getAllByRole('row')).toHaveLength(11);
        expect(within(partyTable).getByText('recipient-000')).toBeTruthy();
        expect(within(partyTable).queryByText('recipient-010')).toBeNull();
        expect(screen.queryByTestId('pending-payload')).toBeNull();
        fireEvent.click(screen.getByTitle('Show the full text'));
        const fullPayload = await screen.findByTestId('pending-payload');
        await waitFor(() => expect(fullPayload.textContent).toBe(payload));
        const amountCell = within(partyTable).getAllByRole('row')[1].querySelectorAll('td')[2];
        expect(amountCell.className).toContain('details');

        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        partyTable = screen.getByRole('table');
        expect(within(partyTable).getByText('recipient-010')).toBeTruthy();
        expect(within(partyTable).queryByText('recipient-000')).toBeNull();

        currentLifecycle = lifecycle('confirmed_indexing', {
            block_index: 123,
            data: payload,
            pending: { credits, debits },
        });
        live.emit({ type: 'TX_CONFIRMED', data: currentLifecycle });
        expect(screen.getByText(/XChain indexing/)).toBeTruthy();
        expect(screen.getAllByText('Page 2 of 57')).toHaveLength(2);

        indexed = true;
        currentLifecycle = lifecycle('indexed', { block_index: 123 });
        live.emit({ type: 'TX_INDEXED', data: { tx_hash: HASH } });
        await flushReads();
        expect(screen.getByText('1 confirmations')).toBeTruthy();
        expect(screen.queryByText(/Page \d+ of 57/)).toBeNull();
    });

    it('uses transaction-specific copy when no XChain action is found', () => {
        render(<TransactionPage coin={COIN} id={HASH} data={{ miss: true }} />);

        expect(screen.getByRole('heading', { name: 'No XChain action found' })).toBeTruthy();
        expect(screen.getByText(
            'XChain has no record of an action in this transaction. It may be an ordinary transaction, or the hash may be mistyped.',
        )).toBeTruthy();
        expect(screen.queryByText('The requested record does not exist on this chain.')).toBeNull();
    });

    it.each(['MESSAGE', 'SEND'])('renders the decoded %s icon while pending', (action) => {
        render(<TransactionPage coin={COIN} data={{
            miss: false,
            lifecycle: lifecycle('unconfirmed', { action }),
            network: {},
        }} />);

        const art = screen.getByRole('img', { name: 'Transaction' });
        expect(art.querySelector(`[data-action-icon="${action}"]`)).toBeTruthy();
        expect(art.querySelector('.lucide-circle-dot')).toBeNull();
    });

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
        expect(screen.getByRole('img', { name: 'Transaction' })
            .querySelector('[data-action-icon="SEND"]')).toBeTruthy();
    });

    it('renders every action kind supplied by a waiting transaction', () => {
        render(<TransactionPage coin={COIN} data={{
            miss: false,
            lifecycle: lifecycle('unconfirmed', {
                action: 'SEND',
                actions: ['SEND', 'MESSAGE'],
            }),
            network: {},
        }} />);

        expect(screen.getByText('Actions')).toBeTruthy();
        expect(screen.getByText('SEND, MESSAGE')).toBeTruthy();
        expect(screen.getByText('Unconfirmed, waiting to be mined')).toBeTruthy();
        expect(screen.getByText(HASH)).toBeTruthy();
        expect(screen.getAllByText(SOURCE).length).toBeGreaterThan(0);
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
        expect(screen.getAllByRole('link', { name: 'XCHAIN' })
            .map((link) => link.closest('td')?.textContent).find(Boolean)).toBe('50,000,000 XCHAIN');
        expect(screen.getAllByText('Pending')).toHaveLength(1);
    });

    it('renders basic details for a confirmed transaction with no XChain action', () => {
        render(<TransactionPage coin="DOGE" data={{
            miss: false,
            lifecycle: lifecycle('confirmed', {
                tx_hash: 'd929b086', block_index: '6516380', block_time: 1_799_999_999,
                confirmations: 10, source: null, action: null, data: null,
                pending: { credits: [], debits: [] },
            }),
            network: {},
        }} />);

        expect(screen.getByRole('heading', { level: 1 }).parentElement.textContent)
            .not.toContain('Confirmed');
        expect(screen.getByText('Status').nextElementSibling.textContent)
            .toContain('Confirmed in block 6,516,380');
        expect(screen.getAllByRole('link', { name: '6,516,380' })
            .every((link) => link.getAttribute('href') === '/DOGE/block/6516380')).toBe(true);
        expect(screen.getByText('10 confirmations')).toBeTruthy();
        expect(screen.getByText(/This transaction holds no XChain action itself/)).toBeTruthy();
        expect(screen.getByText(/It may be an ordinary payment/)).toBeTruthy();
        expect(screen.getByText('d929b086')).toBeTruthy();
    });

    it('does not claim a configured network source has missed a transaction when it is unavailable', () => {
        render(<TransactionPage coin={COIN} data={{
            miss: false,
            lifecycle: lifecycle('unavailable'),
            network: {},
        }} />);

        expect(screen.getByText('This explorer cannot tell right now. We will keep looking.')).toBeTruthy();
        expect(screen.queryByText(/does not see this transaction/)).toBeNull();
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
    ])('renders a retrying network status after %s falls back to an unknown tx_state', async (label, miss) => {
        const client = {
            read: vi.fn((endpoint) => {
                if (endpoint === 'transactionWithPrimaryAction') return miss();
                if (endpoint === 'txState') return Promise.resolve({ state: 'unknown' });
                throw new Error(`Unexpected read: ${endpoint}`);
            }),
            readNetwork: vi.fn(() => Promise.resolve({ network: { block: 123 } })),
        };
        render(<TransactionPage coin={COIN} id={HASH} client={client} />);

        expect(await screen.findByText(
            'This explorer does not see this transaction on the network right now. It may have been dropped or may not have arrived. We will keep looking.',
        )).toBeTruthy();
        expect(screen.queryByRole('heading', { name: 'No XChain action found' })).toBeNull();
        expect(client.read).toHaveBeenCalledWith('txState', { COIN, HASH }, {
            query: { view: 'summary', limit: 10 },
        });
    });

    it('moves from unconfirmed to confirmed to indexed and keeps the last state on removal', async () => {
        const live = feedHarness();
        let current = lifecycle('unconfirmed');
        let indexed = false;
        const tx = indexedTx();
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

    it('shows dropped or replaced calmly and keeps polling', async () => {
        vi.useFakeTimers();
        const client = {
            read: vi.fn((endpoint) => {
                if (endpoint === 'transactionWithPrimaryAction') {
                    return Promise.reject(Object.assign(new Error('miss'), { status: 404 }));
                }
                if (endpoint === 'txState') return Promise.resolve(lifecycle('dropped'));
                throw new Error(`Unexpected read: ${endpoint}`);
            }),
            readNetwork: vi.fn(() => Promise.resolve({ network: { block: 123 } })),
        };
        render(<TransactionPage coin={COIN} data={{
            miss: false,
            lifecycle: lifecycle('unconfirmed'),
            network: {},
        }} client={client} />);

        await act(async () => vi.advanceTimersByTimeAsync(5_000));
        await flushReads();
        expect(screen.getByText('Dropped or replaced')).toBeTruthy();
        const calls = client.read.mock.calls.length;

        await act(async () => vi.advanceTimersByTimeAsync(15_000));
        expect(client.read.mock.calls.length).toBeGreaterThan(calls);
    });

    it('moves a pending transaction response to the normal mined view while open', async () => {
        const live = feedHarness();
        let indexed = false;
        const tx = indexedTx();
        const pending = {
            pending: true,
            tx_hash: HASH,
            source: SOURCE,
            actions: [{ action: 'SEND', action_index: null }],
        };
        const client = {
            read: vi.fn((endpoint) => {
                if (endpoint === 'transactionWithPrimaryAction') {
                    return Promise.resolve(indexed ? tx : pending);
                }
                if (endpoint === 'txState') {
                    return Promise.resolve(lifecycle('unconfirmed', {
                        source: SOURCE,
                        action: 'SEND',
                    }));
                }
                throw new Error(`Unexpected read: ${endpoint}`);
            }),
            readNetwork: vi.fn(() => Promise.resolve({ network: { block: 123 } })),
        };

        render(<TransactionPage coin={COIN} id={HASH} client={client} liveFeed={live.feed} />);
        expect(await screen.findByText('Unconfirmed, waiting to be mined')).toBeTruthy();
        expect(client.read).not.toHaveBeenCalledWith('action', { COIN, INDEX: null });

        indexed = true;
        live.emit({ type: 'TX_INDEXED', data: { tx_hash: HASH } });
        await flushReads();

        expect(screen.getByText('1 confirmations')).toBeTruthy();
        expect(screen.queryByText('Unconfirmed, waiting to be mined')).toBeNull();
    });

    it('reaches the indexed view and keeps checking while its block is recent', async () => {
        vi.useFakeTimers();
        const live = feedHarness();
        let indexed = false;
        const client = {
            read: vi.fn((endpoint) => {
                if (endpoint === 'transactionWithPrimaryAction') {
                    return indexed
                        ? Promise.resolve(indexedTx())
                        : Promise.reject(Object.assign(new Error('miss'), { status: 404 }));
                }
                if (endpoint === 'txState') {
                    return Promise.resolve(lifecycle('confirmed_indexing', { block_index: 123 }));
                }
                throw new Error(`Unexpected read: ${endpoint}`);
            }),
            readNetwork: vi.fn(() => Promise.resolve({ network: { block: 123 } })),
        };
        render(<TransactionPage coin={COIN} id={HASH} client={client} liveFeed={live.feed} />);
        await flushReads();
        expect(screen.getByText(/XChain indexing/)).toBeTruthy();

        indexed = true;
        await act(async () => vi.advanceTimersByTimeAsync(5_000));
        await flushReads();
        expect(screen.getByText('1 confirmations')).toBeTruthy();
        const readsAtFinalState = client.read.mock.calls.length;

        await act(async () => vi.advanceTimersByTimeAsync(15_000));
        expect(client.read.mock.calls.length).toBeGreaterThan(readsAtFinalState);
    });

    it('rereads a newly indexed transaction and can return it to waiting after a reorg', async () => {
        vi.useFakeTimers();
        const live = feedHarness('connected');
        const waiting = lifecycle('unconfirmed');
        const tx = indexedTx();
        const client = {
            read: vi.fn((endpoint) => {
                if (endpoint === 'transactionWithPrimaryAction') {
                    return Promise.reject(Object.assign(new Error('miss'), { status: 404 }));
                }
                if (endpoint === 'txState') return Promise.resolve(waiting);
                throw new Error(`Unexpected read: ${endpoint}`);
            }),
            readNetwork: vi.fn(() => Promise.resolve({ network: { block: 123 } })),
        };
        render(<TransactionPage coin={COIN} id={HASH} client={client} liveFeed={live.feed} data={{
            miss: false,
            tx,
            primary: tx.primary_action,
            network: { network: { block: 123 } },
            confirmations: 1,
        }} />);

        expect(screen.getByText('1 confirmations')).toBeTruthy();
        await act(async () => vi.advanceTimersByTimeAsync(30_000));
        await flushReads();

        expect(screen.getByText('Unconfirmed, waiting to be mined')).toBeTruthy();
    });

    it('cancels disconnected polling as soon as the socket opens', async () => {
        vi.useFakeTimers();
        const live = feedHarness();
        const client = { read: vi.fn() };
        render(<TransactionPage coin={COIN} data={{
            miss: false,
            lifecycle: lifecycle('unconfirmed'),
            network: {},
        }} client={client} liveFeed={live.feed} />);

        await act(async () => vi.advanceTimersByTimeAsync(4_999));
        live.setConnection('connected');
        await act(async () => vi.advanceTimersByTimeAsync(10_000));
        expect(client.read).not.toHaveBeenCalled();
    });

    it('pauses disconnected polling while hidden and reads once when visible', async () => {
        vi.useFakeTimers();
        let hidden = true;
        vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
        const live = feedHarness();
        const client = {
            read: vi.fn((endpoint) => {
                if (endpoint === 'transactionWithPrimaryAction') {
                    return Promise.reject(Object.assign(new Error('miss'), { status: 404 }));
                }
                if (endpoint === 'txState') return Promise.resolve(lifecycle('unconfirmed'));
                throw new Error(`Unexpected read: ${endpoint}`);
            }),
            readNetwork: vi.fn(() => Promise.resolve({ network: { block: 123 } })),
        };
        render(<TransactionPage coin={COIN} data={{
            miss: false,
            lifecycle: lifecycle('unconfirmed'),
            network: {},
        }} client={client} liveFeed={live.feed} />);

        await act(async () => vi.advanceTimersByTimeAsync(10_000));
        expect(client.read).not.toHaveBeenCalled();
        hidden = false;
        act(() => document.dispatchEvent(new Event('visibilitychange')));
        await flushReads();
        expect(client.read).toHaveBeenCalledWith(
            'transactionWithPrimaryAction',
            { COIN, HASH },
            { query: { include: 'primary_action' } },
        );
    });

    it('uses the 30 second indexing backstop while the socket is open', async () => {
        vi.useFakeTimers();
        const live = feedHarness('connected');
        const client = {
            read: vi.fn((endpoint) => {
                if (endpoint === 'transactionWithPrimaryAction') {
                    return Promise.reject(Object.assign(new Error('miss'), { status: 404 }));
                }
                if (endpoint === 'txState') {
                    return Promise.resolve(lifecycle('confirmed_indexing', { block_index: 123 }));
                }
                throw new Error(`Unexpected read: ${endpoint}`);
            }),
            readNetwork: vi.fn(() => Promise.resolve({ network: { block: 123 } })),
        };
        render(<TransactionPage coin={COIN} data={{
            miss: false,
            lifecycle: lifecycle('confirmed_indexing', { block_index: 123 }),
            network: {},
        }} client={client} liveFeed={live.feed} />);

        await act(async () => vi.advanceTimersByTimeAsync(29_999));
        expect(client.read).not.toHaveBeenCalled();
        await act(async () => vi.advanceTimersByTimeAsync(1));
        await flushReads();
        expect(client.read.mock.calls.filter(([endpoint]) => (
            endpoint === 'transactionWithPrimaryAction'
        ))).toHaveLength(2);
    });

    it('reads once when the indexer wait deadline passes on an open socket', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-18T00:00:00Z'));
        const live = feedHarness('connected');
        const pending = lifecycle('confirmed_indexing', {
            block_index: 123,
            indexer: { wait_clears_at: '2026-12-18T00:00:10Z' },
        });
        const client = {
            read: vi.fn((endpoint) => {
                if (endpoint === 'transactionWithPrimaryAction') {
                    return Promise.reject(Object.assign(new Error('miss'), { status: 404 }));
                }
                if (endpoint === 'txState') {
                    return Promise.resolve(pending);
                }
                throw new Error(`Unexpected read: ${endpoint}`);
            }),
            readNetwork: vi.fn(() => Promise.resolve({ network: { block: 123 } })),
        };
        render(<TransactionPage coin={COIN} data={{
            miss: false,
            lifecycle: pending,
            network: {},
        }} client={client} liveFeed={live.feed} />);

        await act(async () => vi.advanceTimersByTimeAsync(9_999));
        expect(client.read).not.toHaveBeenCalled();
        await act(async () => vi.advanceTimersByTimeAsync(1));
        await flushReads();
        expect(client.read.mock.calls.filter(([endpoint]) => (
            endpoint === 'transactionWithPrimaryAction'
        ))).toHaveLength(2);

        await act(async () => vi.advanceTimersByTimeAsync(30_000));
        expect(client.read.mock.calls.filter(([endpoint]) => (
            endpoint === 'transactionWithPrimaryAction'
        ))).toHaveLength(2);
    });
});
