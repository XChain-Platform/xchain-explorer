// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AddressPage, AddressView } from '../../src/pages/address/AddressPage.jsx';
import { addressPendingColumns } from '../../src/pages/address/addressPendingColumns.jsx';
import { pendingRowsForTab } from '../../src/pages/address/addressPending.js';
import { fakeAddress } from '../helpers/fakeAddress.js';
import { DataTable } from '../../src/parts/DataTable.jsx';
import { ComposedPage, composedConfig } from '../../src/templates/composed.js';
import { setPreference } from '../../src/shell/preferences.js';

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

function pendingResponse(amount = '50000000') {
    return {
        data: [{
            tx_hash: HASH,
            block_index: 123,
            block_time: 1_700_000_100,
            source: ADDRESS,
            action: 'SEND',
            data: `SEND|0|XCHAIN|${amount}|1destination|memo`,
            pending: {
                credits: [{ address: '1destination', tick: 'XCHAIN', amount }],
                debits: [{ address: ADDRESS, tick: 'XCHAIN', amount }],
            },
        }],
        total: 1,
        totals: [{ tick: 'XCHAIN', credit: '0', debit: amount }],
    };
}

afterEach(() => {
    window.localStorage.clear();
    cleanup();
    vi.useRealTimers();
    window.history.replaceState(null, '', '/');
});

describe('pending lists', () => {
    it('labels a bounded 570-recipient address result in sends and history', () => {
        const credits = Array.from({ length: 10 }, (_, index) => ({
            address: `recipient-${index}`,
            tick: 'TOK',
            amount: '1',
        }));
        const pending = { data: [{
            tx_hash: HASH,
            source: ADDRESS,
            action: 'SEND',
            data: 'SEND|1|TOK|bounded',
            pending: { credits, debits: [] },
            pending_counts: { credits: 570, debits: 570 },
            recipient_total: '570',
            recipient_tick: 'TOK',
        }] };

        for (const tab of ['history', 'sends']) {
            const rows = pendingRowsForTab(pending, ADDRESS, tab);
            expect(rows).toHaveLength(1);
            const view = render(
                <DataTable columns={addressPendingColumns(tab)} rows={rows} context={{ coin: 'TBTC' }} />,
            );
            expect(view.getByRole('table').querySelectorAll('tbody tr')).toHaveLength(1);
            expect(view.getAllByRole('link', { name: 'View transaction' })[0].getAttribute('href'))
                .toBe(`/TBTC/tx/${HASH}`);
            if (tab === 'history') {
                expect(view.queryByText('SEND|1|TOK|bounded')).toBeNull();
                expect(view.getByText((content, node) => (
                    node.tagName === 'TD' && node.textContent === '570 TOK to 570 recipients'
                ))).toBeTruthy();
            } else {
                expect(view.getByRole('link', { name: '570 recipients' }).getAttribute('href'))
                    .toBe(`/TBTC/tx/${HASH}`);
                expect(view.getByRole('link', { name: 'TOK' })).toBeTruthy();
                expect(view.getByText('570')).toBeTruthy();
            }
            view.unmount();
        }
    });

    it.each([1, 2])('keeps %i small waiting send action in one recipient-shaped row', (count) => {
        const credits = Array.from({ length: count }, (_, index) => ({
            address: fakeAddress(`recipient-${index}`),
            tick: 'TOK',
            amount: String(index + 1),
        }));
        const pending = { data: [{
            tx_hash: HASH,
            source: ADDRESS,
            action: 'SEND',
            pending: { credits, debits: [] },
            pending_counts: { credits: count, debits: count },
            recipient_total: String(count === 1 ? 1 : 3),
            recipient_tick: 'TOK',
        }] };

        const rows = pendingRowsForTab(pending, ADDRESS, 'sends');
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
            amount: count === 1 ? '1' : '3',
            tick: 'TOK',
        });
        const view = render(
            <DataTable columns={addressPendingColumns('sends')} rows={rows} context={{ coin: 'TBTC' }} />,
        );
        expect(view.getByRole('table').querySelectorAll('tbody tr')).toHaveLength(1);
        if (count === 1) {
            expect(view.getByRole('link', { name: fakeAddress('recipient-0') })).toBeTruthy();
        } else {
            expect(view.getByRole('link', { name: '2 recipients' }).getAttribute('href'))
                .toBe(`/TBTC/tx/${HASH}`);
        }
    });

    it('keeps every indexed pager unchanged with 12 waiting actions', async () => {
        setPreference('rows', 30);
        const indexed = Array.from({ length: 25 }, (_, index) => ({
            action: 'SEND',
            action_index: 25 - index,
            address: ADDRESS,
            amount: '1',
            block_index: 1_025 - index,
            destination: `indexed-recipient-${index}`,
            source: ADDRESS,
            tick: 'TOK',
            timestamp: 1_700_000_000 - index,
        }));
        const waiting = Array.from({ length: 12 }, (_, index) => ({
            action: 'SEND',
            first_seen: 1_800_000_000 + index,
            pending: {
                credits: [{ address: `waiting-recipient-${index}`, amount: '1', tick: 'TOK' }],
                debits: [{ address: ADDRESS, amount: '1', tick: 'TOK' }],
            },
            source: ADDRESS,
            state: 'unconfirmed',
            tx_hash: `waiting-${index}`,
        }));
        const lists = Object.fromEntries(
            ['addressHistory', 'addressDebits', 'addressCredits', 'addressSends']
                .map((endpoint) => [endpoint, indexed]),
        );
        const client = {
            read: vi.fn((endpoint, params, options = {}) => {
                const rows = lists[endpoint];
                if (!rows) throw new Error(`Unexpected read: ${endpoint}`);
                const limit = 10;
                const page = Number(options.query?.page) || 1;
                return Promise.resolve({
                    data: rows.slice((page - 1) * limit, page * limit),
                    total: rows.length,
                });
            }),
            readTabCounts: vi.fn(() => Promise.resolve({
                data: [{ credits: 25, debits: 25, escrows: 0, executions: 0, fees: 0, sends: 25 }],
            })),
            readCount: vi.fn(() => Promise.resolve({ total: 0 })),
        };
        const balances = Array.from({ length: 25 }, (_, index) => ({
            amount: '1', coin_price: '1', decimals: 8, tick: `B${index}`,
        }));
        render(<AddressView
            address={ADDRESS}
            client={client}
            coin="TBTC"
            data={{
                balances: { data: balances, total: 25 },
                historyTotal: 25,
                info: { address: ADDRESS },
                network: { coin: { name: 'Bitcoin' } },
                pending: {
                    data: waiting,
                    total: 12,
                    totals: [{ credit: '0', debit: '12', tick: 'TOK' }],
                },
            }}
        />);

        expect(screen.getAllByText('25 tokens')).toHaveLength(2);
        expect(screen.getByRole('table').querySelectorAll('tbody tr')).toHaveLength(26);
        setPreference('rows', 10);

        for (const tab of ['History', 'Debits', 'Credits', 'Sends']) {
            fireEvent.click(screen.getByRole('tab', { name: tab }));
            await screen.findAllByText('Page 1 of 3');
            const seen = new Set();
            for (let page = 1; page <= 3; page += 1) {
                await waitFor(() => {
                    expect(screen.getAllByText(`Page ${page} of 3`).length).toBeGreaterThan(0);
                });
                const table = screen.getByRole('table');
                table.querySelectorAll('tbody tr').forEach((row) => {
                    const link = row.querySelector('a[href*="/action/"]')
                        ?? row.querySelector('a[href*="/block/"]');
                    if (link) seen.add(link.getAttribute('href'));
                });
                const pendingLinks = within(table).queryAllByRole('link', { name: 'View transaction' });
                expect(pendingLinks).toHaveLength(page === 1 && tab !== 'Credits' ? 10 : 0);
                if (page < 3) fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
            }
            expect(seen).toHaveLength(25);
            expect(screen.getAllByText('25 results').length).toBeGreaterThan(0);
        }
    }, 15_000);

    it('aggregates credits and debits to one row per 4,310-recipient action', () => {
        const recipient = 'recipient';
        const returnedCredits = [
            { address: recipient, amount: '1', tick: 'TOK' },
            ...Array.from({ length: 9 }, (_, index) => ({
                address: `other-${index}`, amount: '1', tick: 'TOK',
            })),
        ];
        const pending = { data: [{
            action: 'SEND',
            pending: {
                credits: returnedCredits,
                debits: Array.from({ length: 10 }, () => ({ address: ADDRESS, amount: '1', tick: 'TOK' })),
            },
            pending_counts: { credits: 4_310, debits: 4_310 },
            pending_totals: {
                credits: [{ amount: '1', tick: 'TOK' }],
                debits: [{ amount: '4310', tick: 'TOK' }],
            },
            recipient_count: 4_310,
            recipient_tick: 'TOK',
            recipient_total: '4310',
            source: ADDRESS,
            tx_hash: HASH,
        }] };

        expect(pendingRowsForTab(pending, ADDRESS, 'credits')).toEqual([]);
        expect(pendingRowsForTab(pending, ADDRESS, 'debits')).toHaveLength(1);
        expect(pendingRowsForTab(pending, ADDRESS, 'debits')[0].amount).toBe('4310');
        expect(pendingRowsForTab(pending, recipient, 'credits')).toHaveLength(1);
        expect(pendingRowsForTab(pending, recipient, 'credits')[0].amount).toBe('1');
    });

    it('shows a final View column and safe SEND details for every waiting row', async () => {
        const hash = 'batch-hash';
        const raw = `SEND|1|TOK|2|recipient-a|3|recipient-b|memo`;
        const client = { read: vi.fn((endpoint) => Promise.resolve(
            endpoint === 'pending'
                ? {
                    data: [{
                        tx_hash: 'confirmed-hash',
                        block_index: 123,
                        block_time: 1_700_000_100,
                        source: ADDRESS,
                        action: 'SEND',
                        data: raw,
                        pending: {
                            credits: [
                                { address: 'recipient-a', tick: 'TOK', amount: '2' },
                                { address: 'recipient-b', tick: 'TOK', amount: '3' },
                            ],
                            debits: [
                                { address: ADDRESS, tick: 'TOK', amount: '2' },
                                { address: ADDRESS, tick: 'TOK', amount: '3' },
                            ],
                        },
                    }],
                    total: 1,
                }
                : {
                    data: [
                        { tx_hash: hash, first_seen: 1_700_000_000, source: ADDRESS, action: 'SEND', data: raw },
                        { tx_hash: hash, first_seen: 1_700_000_001, source: ADDRESS, action: 'SEND', data: raw },
                        { tx_hash: 'raw-hash', first_seen: 1_700_000_002, source: ADDRESS, action: 'MYSTERY', data: 'MYSTERY|opaque' },
                    ],
                    total: 3,
                },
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

        const table = await screen.findByRole('table');
        const headers = within(table).getAllByRole('columnheader');
        expect(headers.at(-1).textContent).toBe('View');
        expect(within(table).getAllByTitle('5 TOK to 2 recipients')).toHaveLength(3);
        expect(within(table).getByText('MYSTERY|opaque')).toBeTruthy();
        const batchViews = within(table).getAllByRole('link', { name: 'View transaction' })
            .filter((link) => link.getAttribute('href') === `/TBTC/tx/${hash}`);
        expect(batchViews).toHaveLength(2);
        expect(within(table).getByRole('link', { name: 'Block 123' })).toBeTruthy();
        expect(within(table).getAllByRole('link', { name: 'View transaction' })
            .map((link) => link.getAttribute('href'))).toContain('/TBTC/tx/confirmed-hash');
    });

    it.each([
        ['unconfirmed', null, 1_700_000_000],
        ['confirmed_indexing', '123', null],
    ])('shows 246 %s SEND rows on every sender and recipient tab that owns them', async (
        stage,
        blockIndex,
        firstSeen,
    ) => {
        const recipient = '1recipient';
        const rows = Array.from({ length: 246 }, (_, index) => ({
            action: 'SEND',
            action_index: null,
            block_index: blockIndex,
            block_time: blockIndex === null ? null : 1_700_000_100,
            data: `SEND|0|XCHAIN|246|${recipient}|memo`,
            first_seen: firstSeen,
            pending: {
                credits: [{ address: recipient, tick: 'XCHAIN', amount: '246' }],
                debits: [{ address: ADDRESS, tick: 'XCHAIN', amount: '246' }],
            },
            source: ADDRESS,
            state: stage,
            tx_hash: `${HASH}-${index}`,
        }));

        for (const [address, tabs] of [
            [ADDRESS, ['History', 'Debits', 'Sends']],
            [recipient, ['History', 'Credits', 'Sends']],
        ]) {
            const pending = {
                data: rows,
                total: rows.length,
                totals: [{
                    tick: 'XCHAIN',
                    credit: address === recipient ? String(246 * 246) : '0',
                    debit: address === ADDRESS ? String(246 * 246) : '0',
                }],
            };
            const miss = Object.assign(new Error('not indexed'), { status: 400 });
            const client = {
                read: vi.fn((endpoint) => {
                    if (endpoint === 'address') return Promise.reject(miss);
                    if (endpoint === 'addressBalances') return Promise.reject(miss);
                    if (endpoint === 'addressPending') return Promise.resolve(pending);
                    return Promise.resolve({ data: [], total: 0 });
                }),
                readNetwork: vi.fn(() => Promise.resolve({ coin: { name: 'Bitcoin' } })),
                readCount: vi.fn(() => Promise.resolve({ data: [], total: 0 })),
            };
            const view = render(<AddressPage coin="TBTC" id={address} client={client} />);

            expect(await screen.findByRole('heading', { name: address })).toBeTruthy();
            fireEvent.click(screen.getByRole('tab', { name: 'Balances' }));
            expect(screen.getByText(`(${address === ADDRESS ? '-' : '+'}${(246 * 246).toLocaleString('en-US')} pending)`))
                .toBeTruthy();
            for (const tab of tabs) {
                fireEvent.click(screen.getByRole('tab', { name: tab }));
                const links = await screen.findAllByRole('link', { name: 'View transaction' });
                expect(links).toHaveLength(10);
                expect(links[0].getAttribute('href')).toBe(`/TBTC/tx/${HASH}-0`);
                expect(screen.getByRole('link', { name: 'and 236 more waiting' }).getAttribute('href'))
                    .toBe('/TBTC/mempool');
                expect(screen.queryByText('0 results')).toBeNull();
                expect(screen.getByText('Unconfirmed Actions')).toBeTruthy();
                const status = stage === 'unconfirmed'
                    ? 'Unconfirmed, waiting to be mined'
                    : 'Confirmed in block 123, XChain indexing';
                expect(screen.getAllByText((content, node) => (
                    node.tagName === 'TD' && node.textContent === status
                )).length).toBeGreaterThan(0);
            }
            view.unmount();
        }
    }, 15_000);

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
            ['mempool', { COIN: 'TBTC' }, { query: { limit: 10, view: 'summary' } }],
            ['pending', { COIN: 'TBTC' }, { query: { view: 'summary' } }],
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
            'Details',
            'Transaction',
            'View',
        ]);
        const table = screen.getByRole('table');
        const columnWidths = [...table.querySelectorAll('col')].map((column) => column.style.width);
        expect(table.className).toContain('mempoolTable');
        // Details takes the leftover width; no cell may wrap, which keeps every row one line high.
        expect(columnWidths).toEqual(['', '', '8rem', '14rem', '', '9rem', '6rem'].map(
            (width, index) => (index < 2 ? columnWidths[index] : width),
        ));
        for (const cell of table.querySelectorAll('td')) expect(cell.className).not.toContain('details');
        expect(table.querySelector('br')).toBeNull();
        const css = readFileSync('web/src/templates/composedPage.module.css', 'utf8');
        expect(css).toMatch(/\.mempoolTable a\[aria-label\^="View"\]\s*{[^}]*margin:\s*-5px 0 -5px auto;/s);
        expect(within(rows[1]).getByRole('link', { name: 'Block 9,999,999' }).getAttribute('href'))
            .toBe('/TBTC/block/9999999');
        expect(within(rows[1]).getByText(HASH)).toBeTruthy();
        expect(within(rows[1]).getByRole('link', { name: 'View transaction' }).getAttribute('href'))
            .toBe(`/TBTC/tx/${HASH}`);
        expect(within(rows[2]).getByText('Unconfirmed')).toBeTruthy();
        expect(rows[1].querySelector('br')).toBeNull();
    });

    it.each(['mempool', 'pending'])('keeps the %s rows when the other pending read fails', async (failed) => {
        const client = { read: vi.fn((endpoint) => {
            if (endpoint === failed) return Promise.reject(new Error(`${failed} unavailable`));
            return Promise.resolve(endpoint === 'pending'
                ? pendingResponse()
                : { data: [{ tx_hash: 'live', action: 'MYSTERY', data: 'MYSTERY|payload' }], total: 1 });
        }) };

        render(
            <ComposedPage
                client={client}
                coin="TBTC"
                network="testnet"
                path="mempool"
                pageConfig={composedConfig('mempool')}
            />,
        );

        expect(await screen.findByRole('link', { name: 'View transaction' })).toBeTruthy();
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('shows an address pending amount and removes it after TX_INDEXED rereads pending', async () => {
        const live = feedHarness();
        let pending = pendingResponse('0.5');
        let indexed = false;
        const client = {
            read: vi.fn((endpoint) => {
                if (endpoint === 'address') return Promise.resolve({ balances: {} });
                if (endpoint === 'addressBalances') {
                    return Promise.resolve({
                        data: [{ tick: 'XCHAIN', amount: '1', coin_price: '0', decimals: 8 }],
                        total: 1,
                    });
                }
                if (endpoint === 'addressPending') return Promise.resolve(pending);
                if (endpoint === 'addressHistory') return Promise.resolve(indexed ? {
                    data: [{
                        action: 'SEND', action_index: 7, block_index: 124,
                        timestamp: 1_700_000_200, tx_hash: HASH,
                    }],
                    total: 1,
                } : { data: [], total: 0 });
                if (endpoint === 'priceSnapshots') return Promise.resolve({ data: [] });
                throw new Error(`Unexpected read: ${endpoint}`);
            }),
            readNetwork: vi.fn(() => Promise.resolve({ coin: { name: 'Bitcoin' } })),
            readCount: vi.fn((endpoint) => Promise.resolve({
                data: [],
                total: endpoint === 'addressHistory' && indexed ? 1 : 0,
            })),
        };
        render(<AddressPage
            coin="TBTC"
            id={ADDRESS}
            client={client}
            liveFeed={live.feed}
        />);

        expect(await screen.findByText('(-0.5 pending)', {}, { timeout: 5_000 })).toBeTruthy();
        fireEvent.click(screen.getByRole('tab', { name: 'History' }));
        expect(await screen.findByText(/Confirmed in block/)).toBeTruthy();
        expect(screen.getByRole('link', { name: 'View transaction' }).getAttribute('href'))
            .toBe(`/TBTC/tx/${HASH}`);

        pending = { data: [], total: 0, totals: [] };
        indexed = true;
        live.emit({ type: 'TX_INDEXED', data: { tx_hash: HASH, source: ADDRESS } });
        await waitFor(() => {
            expect(screen.queryByText('(-0.5 pending)')).toBeNull();
        });
        await waitFor(() => {
            expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'addressHistory').length)
                .toBeGreaterThan(0);
        });
        expect((await screen.findByRole('link', { name: '124' })).getAttribute('href'))
            .toBe('/TBTC/block/124');
        expect(screen.queryByRole('link', { name: 'View transaction' })).toBeNull();
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'addressPending'))
            .toHaveLength(2);
    });

    it('polls and clears an address pending amount when only totals report it', async () => {
        vi.useFakeTimers();
        let pending = { ...pendingResponse('0.5'), data: [] };
        const client = {
            read: vi.fn((endpoint) => {
                if (endpoint === 'address') return Promise.resolve({ balances: {} });
                if (endpoint === 'addressBalances') {
                    return Promise.resolve({
                        data: [{ tick: 'XCHAIN', amount: '1', coin_price: '0', decimals: 8 }],
                        total: 1,
                    });
                }
                if (endpoint === 'addressPending') return Promise.resolve(pending);
                if (endpoint === 'addressHistory') return Promise.resolve({ data: [], total: 0 });
                if (endpoint === 'priceSnapshots') return Promise.resolve({ data: [] });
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
            await Promise.resolve();
            await Promise.resolve();
        });
        expect(screen.getByText('(-0.5 pending)')).toBeTruthy();

        pending = { data: [], total: 0, totals: [] };
        await act(async () => vi.advanceTimersByTimeAsync(5_000));
        await act(async () => {
            await Promise.resolve();
            await Promise.resolve();
        });
        expect(screen.queryByText('(-0.5 pending)')).toBeNull();
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'addressPending'))
            .toHaveLength(2);
    });
});

describe('mempool paging', () => {
    function mempoolClient(blockCount, total) {
        const row = (prefix, index) => ({
            action: 'SEND', source: ADDRESS, data: 'SEND|0|TOK|1|x',
            tx_hash: `${prefix}-${index}`, first_seen: 1_800_000_000 - index,
        });
        return { read: vi.fn(async (endpoint, params, options = {}) => {
            if (endpoint === 'pending') {
                return {
                    data: Array.from({ length: blockCount }, (_, index) => ({
                        ...row('block', index), block_index: 100, block_time: 1_800_000_000,
                    })),
                    total: blockCount,
                };
            }
            const limit = Number(options.query.limit);
            const start = (Number(options.query.page || 1) - 1) * limit;
            return {
                data: Array.from({ length: Math.max(0, Math.min(limit, total - start)) },
                    (_, index) => row('waiting', start + index)),
                total,
            };
        }) };
    }
    const hashes = (container) => [...container.querySelectorAll('tbody tr span[title]')]
        .map((cell) => cell.getAttribute('title')).filter((title) => /^(block|waiting)-/.test(title));

    it.each([[10, 25], [10, 500], [50, 500]])(
        'draws %i rows a page of %i with two reads',
        async (size, total) => {
            setPreference('rows', size);
            window.history.replaceState(null, '', '/TBTC/mempool');
            const client = mempoolClient(0, total);
            const view = render(<ComposedPage client={client} coin="TBTC" path="mempool"
                pageConfig={composedConfig('mempool')} />);
            await waitFor(() => expect(view.container.querySelectorAll('tbody tr')).toHaveLength(size));
            expect(client.read).toHaveBeenCalledTimes(2);
            expect(screen.getAllByText(`Page 1 of ${Math.ceil(total / size)}`)).toHaveLength(2);

            fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
            await waitFor(() => expect(hashes(view.container)[0]).toBe(`waiting-${size}`));
            expect(client.read).toHaveBeenCalledTimes(4);
        },
    );

    it('carries block rows onto later pages without dropping or repeating a row', async () => {
        window.history.replaceState(null, '', '/TBTC/mempool');
        const client = mempoolClient(13, 30);
        const view = render(<ComposedPage client={client} coin="TBTC" path="mempool"
            pageConfig={composedConfig('mempool')} />);
        const seen = [];
        for (let page = 1; page <= 5; page += 1) {
            await waitFor(() => expect(screen.getAllByText(`Page ${page} of 5`)).toHaveLength(2));
            await waitFor(() => expect(hashes(view.container)).toHaveLength(page < 5 ? 10 : 3));
            await waitFor(() => expect(hashes(view.container).some((h) => seen.includes(h))).toBe(false));
            seen.push(...hashes(view.container));
            if (page < 5) fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        }
        expect(seen).toEqual([
            ...Array.from({ length: 13 }, (_, index) => `block-${index}`),
            ...Array.from({ length: 30 }, (_, index) => `waiting-${index}`),
        ]);
    });

    it('has no pager when the mempool is empty', async () => {
        window.history.replaceState(null, '', '/TBTC/mempool');
        const client = mempoolClient(0, 0);
        render(<ComposedPage client={client} coin="TBTC" path="mempool"
            pageConfig={composedConfig('mempool')} />);
        await screen.findByRole('table');
        expect(screen.queryByRole('navigation', { name: 'List pages' })).toBeNull();
    });
});
