// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useTabCounts } from '../../src/lists/useTabCounts.js';

afterEach(cleanup);

const params = { COIN: 'TBTC', QUERY: 'XCHAIN', TICK: 'XCHAIN' };

const ADDRESS_TABS = [
    { key: 'balances' },
    { key: 'history', endpoint: 'addressHistory' },
    { key: 'debits', endpoint: 'addressDebits' },
    { key: 'credits', endpoint: 'addressCredits' },
    { key: 'fees', endpoint: 'addressFees' },
    { key: 'executions', endpoint: 'addressExecutions' },
    { key: 'sends', endpoint: 'addressSends' },
    { key: 'escrows', endpoint: 'addressEscrows' },
];

const TOKEN_TABS = [
    { key: 'overview' },
    { key: 'details' },
    { key: 'history', endpoint: 'tokenHistory' },
    { key: 'holders', endpoint: 'tokenHolders' },
    { key: 'mints', endpoint: 'tokenMints' },
    { key: 'sends', endpoint: 'tokenSends' },
    { key: 'issues', endpoint: 'tokenIssues' },
];

function CountsHarness({ client, countsEndpoint, visible, initialCounts, initialResponses }) {
    const state = useTabCounts({
        client,
        countsEndpoint,
        subjectKey: `${countsEndpoint}:XCHAIN`,
        params,
        visible,
        initialCounts,
        initialResponses,
    });
    return <output>{JSON.stringify(state.counts)}</output>;
}

describe('aggregate tab counts', () => {
    it.each([
        {
            label: 'address',
            endpoint: 'addressCounts',
            visible: ADDRESS_TABS,
            response: [{ credits: 12, debits: 11, escrows: 16, executions: 14, fees: 13, sends: 15 }],
            initialCounts: { history: 8 },
            initialResponses: { balances: { total: 7, data: [] } },
            expected: {
                balances: 7,
                history: 8,
                debits: 11,
                credits: 12,
                fees: 13,
                executions: 14,
                sends: 15,
                escrows: 16,
            },
        },
        {
            label: 'token',
            endpoint: 'tokenCounts',
            visible: TOKEN_TABS,
            response: [{ history: 21, holders: 22, issues: 25, mints: 23, sends: 24 }],
            initialCounts: {},
            initialResponses: {},
            expected: { history: 21, holders: 22, mints: 23, sends: 24, issues: 25 },
        },
    ])('uses one $label aggregate request and preserves displayed counts', async ({
        endpoint, visible, response, initialCounts, initialResponses, expected,
    }) => {
        const client = {
            readTabCounts: vi.fn().mockResolvedValue(response),
            readCount: vi.fn(),
            read: vi.fn(),
        };

        render(
            <CountsHarness
                client={client}
                countsEndpoint={endpoint}
                visible={visible}
                initialCounts={initialCounts}
                initialResponses={initialResponses}
            />,
        );

        expect(client.readTabCounts).toHaveBeenCalledOnce();
        expect(client.readTabCounts).toHaveBeenCalledWith(endpoint, params);
        await waitFor(() => expect(JSON.parse(screen.getByRole('status').textContent)).toEqual(expected));
        expect(client.readCount).not.toHaveBeenCalled();
    });

    it('falls back to every visible per-tab count when the aggregate request fails', async () => {
        const totals = {
            addressDebits: 31,
            addressCredits: 32,
            addressFees: 33,
            addressExecutions: 34,
            addressSends: 35,
            addressEscrows: 36,
        };
        const client = {
            readTabCounts: vi.fn().mockRejectedValue(Object.assign(new Error('not found'), { status: 404 })),
            readCount: vi.fn((endpoint) => Promise.resolve({ total: totals[endpoint] })),
            read: vi.fn(),
        };

        render(
            <CountsHarness
                client={client}
                countsEndpoint="addressCounts"
                visible={ADDRESS_TABS}
                initialCounts={{ history: 28 }}
                initialResponses={{ balances: { total: 27, data: [] } }}
            />,
        );

        await waitFor(() => expect(client.readCount).toHaveBeenCalledTimes(6));
        await waitFor(() => expect(JSON.parse(screen.getByRole('status').textContent)).toEqual({
            balances: 27,
            history: 28,
            debits: 31,
            credits: 32,
            fees: 33,
            executions: 34,
            sends: 35,
            escrows: 36,
        }));
        expect(client.readCount.mock.calls.map(([endpoint]) => endpoint)).toEqual([
            'addressDebits',
            'addressCredits',
            'addressFees',
            'addressExecutions',
            'addressSends',
            'addressEscrows',
        ]);
    });
    it.each([
        { label: 'an empty list', response: { data: [], total: 0 } },
        { label: 'a row missing a key', response: [{ credits: 1, debits: 2, escrows: 3, executions: 4, fees: 5 }] },
    ])('falls back to per-tab counts when a 200 aggregate reply is $label', async ({ response }) => {
        const client = {
            readTabCounts: vi.fn().mockResolvedValue(response),
            readCount: vi.fn(() => Promise.resolve({ total: 9 })),
            read: vi.fn(),
        };

        render(
            <CountsHarness
                client={client}
                countsEndpoint='addressCounts'
                visible={ADDRESS_TABS}
                initialCounts={{ history: 8 }}
                initialResponses={{ balances: { total: 7, data: [] } }}
            />,
        );

        await waitFor(() => expect(client.readCount).toHaveBeenCalledTimes(6));
        await waitFor(() => expect(JSON.parse(screen.getByRole('status').textContent)).toMatchObject({
            debits: 9, credits: 9, fees: 9, executions: 9, sends: 9, escrows: 9,
        }));
    });
});
