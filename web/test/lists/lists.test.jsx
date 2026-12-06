// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ListTab } from '../../src/lists/ListTab.jsx';
import { ADDRESS_COLUMNS, TOKEN_COLUMNS } from '../../src/lists/columns.js';
import { useTabCounts } from '../../src/lists/useTabCounts.js';

afterEach(cleanup);

const params = { COIN: 'TBTC', QUERY: 'XCHAIN', TICK: 'XCHAIN' };

const EXPLORER_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const TOKEN_HTML = readFileSync(join(EXPLORER_ROOT, 'src/content/html/token.html'), 'utf8');
const ADDRESS_HTML = readFileSync(join(EXPLORER_ROOT, 'src/content/html/address.html'), 'utf8');

const TOKEN_TABLES = {
    history: 'history',
    holders: 'holder',
    mints: 'mint',
    sends: 'send',
    issues: 'issue',
    orders: 'order',
    markets: 'market',
    airdrops: 'airdrop',
    callbacks: 'callback',
    destroys: 'destroy',
    dispensers: 'dispenser',
    dispenses: 'dispense',
    dividends: 'dividend',
    files: 'file',
    swaps: 'swap',
    sleeps: 'sleep',
    subtokens: 'token',
};

const TOKEN_FALLBACKS = [
    'fees',
    'bridge-transfers',
    'order_matches',
    'swap_matches',
    'links',
    'prices',
];

const ADDRESS_TABLES = {
    balances: 'balance',
    history: 'history',
    debits: 'debit',
    credits: 'credit',
    fees: 'fee',
    sends: 'send',
    escrows: 'escrow',
    mints: 'mint',
    issues: 'issue',
    batches: 'batch',
    dividends: 'dividend',
    dispensers: 'dispenser',
    orders: 'order',
    destroys: 'destroy',
    dispenses: 'dispense',
    messages: 'message',
    airdrops: 'airdrop',
    broadcasts: 'broadcast',
    links: 'link',
    lists: 'list',
    sleeps: 'sleep',
    swaps: 'swap',
    callbacks: 'callback',
    sweeps: 'sweep',
    files: 'file',
    addresses: 'address',
};

const ADDRESS_FALLBACKS = [
    'executions',
    'stakes',
    'delegations',
    'rewards',
    'order_matches',
    'votes',
    'contracts',
];

function tableLabels(html, tableName) {
    const tablePattern = new RegExp(
        `<table\\b[^>]*\\bid=["']datatable-${tableName}["'][^>]*>[\\s\\S]*?<\\/table>`,
        'i',
    );
    const table = html.match(tablePattern)?.[0];
    const head = table?.match(/<thead\b[^>]*>([\s\S]*?)<\/thead>/i)?.[1];

    expect(table, `datatable-${tableName} must exist`).toBeDefined();
    expect(head, `datatable-${tableName} must have a head`).toBeDefined();

    return [...head.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)]
        .map(([, value]) => value
            .replace(/<[^>]*>/g, '')
            .replaceAll('&amp;', '&')
            .replaceAll('&nbsp;', ' ')
            .replace(/\s+/g, ' ')
            .trim())
        .filter((label) => label && label !== '#');
}

function registryLabels(registry, key) {
    return registry[key].map(({ label }) => label);
}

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
        expect(screen.queryByText('0 results')).toBeNull();
        expect(screen.getByRole('status').getAttribute('data-xc-empty-state')).toBe('');
        expect(client.read).not.toHaveBeenCalled();
    });

    it('reads 10 rows, reports the total, and pages', async () => {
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
        expect(client.read).toHaveBeenNthCalledWith(1, 'tokenHolders', params, { query: { limit: 10 } });
        expect(screen.getAllByText('26 results')).toHaveLength(2);
        expect(screen.getByRole('columnheader', { name: 'Estimated Value' })).toBeTruthy();

        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        await screen.findByText('B');
        expect(client.read).toHaveBeenNthCalledWith(
            2,
            'tokenHolders',
            params,
            { query: { limit: 10, page: 2 } },
        );
        expect(screen.getAllByText('Page 2 of 3')).toHaveLength(2);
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
        expect(screen.getAllByText('1 result')).toHaveLength(2);
        expect(screen.getByText('bridged')).toBeTruthy();
        expect(client.read).not.toHaveBeenCalled();
        expect(screen.queryByRole('navigation', { name: 'List pages' })).toBeNull();
    });
});

describe('column registries', () => {
    it('matches every token legacy table head and History fallback', () => {
        for (const [key, tableName] of Object.entries(TOKEN_TABLES)) {
            expect(registryLabels(TOKEN_COLUMNS, key), key).toEqual(tableLabels(TOKEN_HTML, tableName));
        }
        for (const key of TOKEN_FALLBACKS) {
            expect(TOKEN_COLUMNS[key], key).toBe(TOKEN_COLUMNS.history);
        }
        expect(Object.keys(TOKEN_COLUMNS).sort()).toEqual(
            [...Object.keys(TOKEN_TABLES), ...TOKEN_FALLBACKS].sort(),
        );
    });

    it('matches every address legacy table head and History fallback', () => {
        for (const [key, tableName] of Object.entries(ADDRESS_TABLES)) {
            expect(registryLabels(ADDRESS_COLUMNS, key), key).toEqual(tableLabels(ADDRESS_HTML, tableName));
        }
        for (const key of ADDRESS_FALLBACKS) {
            expect(ADDRESS_COLUMNS[key], key).toBe(ADDRESS_COLUMNS.history);
        }
        expect(Object.keys(ADDRESS_COLUMNS).sort()).toEqual(
            [...Object.keys(ADDRESS_TABLES), ...ADDRESS_FALLBACKS].sort(),
        );
    });

    it('keeps registries, column arrays, and column definitions immutable', () => {
        expect(Object.isFrozen(TOKEN_COLUMNS)).toBe(true);
        expect(Object.isFrozen(ADDRESS_COLUMNS)).toBe(true);
        expect(Object.isFrozen(TOKEN_COLUMNS.markets)).toBe(true);
        expect(Object.isFrozen(ADDRESS_COLUMNS.balances[0])).toBe(true);
    });
});
