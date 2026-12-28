// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DetailPage } from '../../../src/templates/DetailPage.jsx';
import { BlockPending } from '../../../src/templates/details/BlockPending.jsx';
import { configs } from '../../../src/templates/details/block.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

afterEach(cleanup);

function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((accept, decline) => {
        resolve = accept;
        reject = decline;
    });
    return { promise, reject, resolve };
}

function blockRecord() {
    return {
        block_index: '163736',
        timestamp: '1795834344',
        actions_hash: 'actions-hash',
        contract_hash: 'contract-hash',
        ledger_hash: 'ledger-hash',
        state_hash: 'state-hash',
    };
}

function renderBlock(client, pageConfig = configs[0]) {
    return render(
        <DetailPage
            coin="TBTC"
            network="testnet"
            type="block"
            query="163736"
            client={client}
            pageConfig={pageConfig}
        />,
    );
}

describe('block detail config', () => {
    it('keeps a compact linked transaction hash usable in the pending block table', () => {
        const hash = '0123456789abcdef'.repeat(4);
        render(<BlockPending coin="TBTC" record={{
            transactions: [{ tx_hash: hash, action: 'SEND' }],
        }} />);

        const link = screen.getByRole('link');
        expect(link.getAttribute('href')).toBe(`/TBTC/tx/${hash}`);
        expect(link.getAttribute('title')).toBe(hash);
        expect(link.textContent).not.toBe(hash);
        expect(link.textContent).toContain(hash.slice(0, 4));
        expect(link.textContent).toContain(hash.slice(-4));
        expect(screen.getByRole('table').className).toContain('pendingTable');
    });

    it('declares the block endpoint, route parameters, and Actions tab', () => {
        expect(configs.map(({ type, endpoint }) => ({ type, endpoint }))).toEqual([
            { type: 'block', endpoint: 'block' },
        ]);
        expect(configs[0].params('163736')).toEqual({ QUERY: '163736' });
        expect(configs[0].tabs.map(({ key, endpoint }) => ({ key, endpoint }))).toEqual([
            { key: 'actions', endpoint: 'blockHistory' },
        ]);
    });

    it.each(configs)('renders $type against its endpoint schemas', async (pageConfig) => {
        const actionsHash = '7c44752faba6f3c1dcdb821b15f5c3824b2ed736fcf16f3bd3e2a5b0b74737fe';
        const destination = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';
        const block = schemaFixture(pageConfig.endpoint, {
            block_index: '163736',
            actions_hash: actionsHash,
            contract_hash: 'contract-hash',
            ledger_hash: 'ledger-hash',
            state_hash: 'state-hash',
        });
        const history = schemaFixture(pageConfig.tabs[0].endpoint, {
            data: [{
                action: 'SEND',
                action_index: '567',
                block_index: '163736',
                timestamp: '1795834344',
                details: { tick: 'XCHAIN', amount: '5', destination },
            }],
            total: 1,
        });
        const client = {
            read: vi.fn((endpoint) => Promise.resolve(
                endpoint === pageConfig.endpoint ? block : history
            )),
        };

        render(
            <DetailPage
                coin="TBTC"
                network="testnet"
                type={pageConfig.type}
                query="163736"
                client={client}
                pageConfig={pageConfig}
            />,
        );

        expect(await screen.findByRole('heading', { name: 'Block 163,736' })).toBeTruthy();
        expect(screen.getByTitle(actionsHash).getAttribute('title')).toBe(actionsHash);
        expect(screen.getByText('contract-hash')).toBeTruthy();
        expect(screen.getByText('ledger-hash')).toBeTruthy();
        expect(screen.getByText('state-hash')).toBeTruthy();
        const table = await screen.findByRole('table');
        expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent))
            .toEqual(['#', 'Block', 'Time', 'Action', 'Details', 'View']);
        expect(within(table).getAllByRole('row')).toHaveLength(2);
        const details = within(table).getByTitle(`5 XCHAIN to ${destination}`);
        const tokenLink = within(details).getByRole('link', { name: 'XCHAIN' });
        expect(tokenLink.getAttribute('href')).toBe('/TBTC/token/XCHAIN');
        expect(tokenLink.previousSibling.textContent).toBe('5 ');
        expect(within(details).getByRole('link', { name: destination }).getAttribute('href'))
            .toBe(`/TBTC/address/${destination}`);
        expect(client.read).toHaveBeenCalledWith(
            'block',
            { COIN: 'TBTC', QUERY: '163736' },
        );
        expect(client.read).toHaveBeenCalledWith(
            'blockHistory',
            { COIN: 'TBTC', QUERY: '163736' },
            { query: { limit: 10 } },
        );
    });

    it('starts the default Actions read with the header and consumes it once', async () => {
        const header = deferred();
        const actions = deferred();
        const client = {
            read: vi.fn((endpoint) => (
                endpoint === 'block' ? header.promise : actions.promise
            )),
        };

        renderBlock(client);

        await waitFor(() => expect(client.read).toHaveBeenCalledTimes(2));
        expect(client.read).toHaveBeenNthCalledWith(
            1,
            'block',
            { COIN: 'TBTC', QUERY: '163736' },
        );
        expect(client.read).toHaveBeenNthCalledWith(
            2,
            'blockHistory',
            { COIN: 'TBTC', QUERY: '163736' },
            { query: { limit: 10 } },
        );

        await act(async () => {
            header.resolve(blockRecord());
            await header.promise;
        });
        expect(await screen.findByRole('heading', { name: 'Block 163,736' })).toBeTruthy();

        await act(async () => {
            actions.resolve({ data: [], total: 0 });
            await actions.promise;
        });
        expect(await screen.findByText('No actions')).toBeTruthy();
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'blockHistory'))
            .toHaveLength(1);
    });

    it('waits for the record before selecting a functional default tab', async () => {
        const header = deferred();
        const actions = deferred();
        const client = {
            read: vi.fn((endpoint) => (
                endpoint === 'block' ? header.promise : actions.promise
            )),
        };
        const pageConfig = { ...configs[0], defaultTab: () => 'actions' };

        renderBlock(client, pageConfig);

        await waitFor(() => expect(client.read).toHaveBeenCalledTimes(1));
        expect(client.read).toHaveBeenCalledWith(
            'block',
            { COIN: 'TBTC', QUERY: '163736' },
        );
        expect(client.read.mock.calls.some(([endpoint]) => endpoint === 'blockHistory'))
            .toBe(false);

        await act(async () => {
            header.resolve(blockRecord());
            await header.promise;
        });
        await waitFor(() => expect(client.read.mock.calls.filter(
            ([endpoint]) => endpoint === 'blockHistory',
        )).toHaveLength(1));
    });

    it('ignores an orphaned tab rejection when the header fails', async () => {
        const header = deferred();
        const actions = deferred();
        const unhandled = vi.fn();
        window.addEventListener('unhandledrejection', unhandled);
        const client = {
            read: vi.fn((endpoint) => (
                endpoint === 'block' ? header.promise : actions.promise
            )),
        };

        renderBlock(client);
        await waitFor(() => expect(client.read).toHaveBeenCalledTimes(2));

        await act(async () => {
            actions.reject(new Error('Actions failed'));
            await Promise.resolve();
            header.reject(new Error('Header failed'));
            await Promise.resolve();
        });

        expect(await screen.findByRole('heading', { name: 'Could not load this page' }))
            .toBeTruthy();
        expect(screen.getByText('Header failed')).toBeTruthy();
        expect(unhandled).not.toHaveBeenCalled();
        window.removeEventListener('unhandledrejection', unhandled);
    });

    it('opens a decoded block, links every transaction, and becomes the indexed view while open', async () => {
        vi.useFakeTimers();
        const waiting = {
            block_index: '163736',
            timestamp: '1795834344',
            block_hash: 'block-hash',
            state: 'confirmed_indexing',
            indexer: { wait_clears_at: new Date(Date.now() + 180_000).toISOString() },
            transactions: [
                { tx_hash: 'tx-one', action: 'SEND', action_index: null },
                { tx_hash: 'tx-two', action: 'MINT', action_index: null },
            ],
        };
        let indexed = false;
        const client = {
            read: vi.fn((endpoint) => {
                if (endpoint === 'block') return Promise.resolve(indexed ? blockRecord() : waiting);
                if (endpoint === 'blockHistory') return Promise.resolve({ data: [], total: 0 });
                throw new Error(`Unexpected read: ${endpoint}`);
            }),
        };

        renderBlock(client);
        await act(async () => {
            await Promise.resolve();
            await Promise.resolve();
        });

        expect(screen.getByRole('heading', { name: 'Block 163,736' })).toBeTruthy();
        expect(screen.getByText((content, node) => (
            node.tagName === 'DD'
            && node.textContent === 'Confirmed in block 163,736, XChain indexing'
        ))).toBeTruthy();
        expect(screen.queryByRole('link', { name: '163,736' })).toBeNull();
        expect(screen.getByText('Clears in about 3 min')).toBeTruthy();
        expect(screen.getByText('block-hash')).toBeTruthy();
        expect(screen.getByRole('link', { name: 'tx-one' }).getAttribute('href'))
            .toBe('/TBTC/tx/tx-one');
        expect(screen.getByRole('link', { name: 'tx-two' }).getAttribute('href'))
            .toBe('/TBTC/tx/tx-two');
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'blockHistory'))
            .toHaveLength(1);

        indexed = true;
        await act(async () => vi.advanceTimersByTimeAsync(5_000));
        await act(async () => {
            await Promise.resolve();
            await Promise.resolve();
        });

        expect(screen.getByText('Actions hash')).toBeTruthy();
        expect(client.read.mock.calls.filter(
            ([endpoint]) => endpoint === 'blockHistory',
        )).toHaveLength(2);
        expect(screen.queryByText(/XChain indexing/)).toBeNull();
        vi.useRealTimers();
    });

    it('omits the pending Hash row when the decoder has no block hash', async () => {
        const client = {
            read: vi.fn((endpoint) => Promise.resolve(endpoint === 'block'
                ? {
                    block_index: '163736', timestamp: '1795834344', block_hash: null,
                    state: 'confirmed_indexing', transactions: [], indexer: {},
                }
                : { data: [], total: 0 })),
        };

        renderBlock(client);
        await act(async () => Promise.resolve());

        expect(screen.queryByText('Hash')).toBeNull();
    });
});
