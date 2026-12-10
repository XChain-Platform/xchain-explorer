// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/pages/executions/executionsLandingData.js', async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        loadExecutionsLanding: vi.fn(actual.loadExecutionsLanding),
    };
});

import { Body, executionsLanding } from '../../../src/pages/executions/ExecutionsLanding.jsx';
import {
    loadExecutionsLanding,
    mergeExecutionsLanding,
} from '../../../src/pages/executions/executionsLandingData.js';
import { ListPage } from '../../../src/templates/ListPage.jsx';
import { configs } from '../../../src/templates/lists/smartContracts.js';
import { EXECUTION_STATS } from '../../fixtures/executionStats.js';

const TESTNET_COINS = ['TBTC', 'TDOGE', 'TLTC'];
const EXECUTIONS_CONFIG = configs.find(({ path }) => path === 'executions');
const TABLE_ROW = {
    action_index: 6443,
    block_index: 68077516,
    timestamp: 1795641650,
    contract_index: 6441,
    caller: 'ndNNBSVgGUvHfh6k3xYmZVstV7nLRacsnH',
    method_name: 'spin',
    gas_used: '1000000',
};

function fixtureClient({ rejectedStatsCoin = null } = {}) {
    return {
        read: vi.fn((resource, { COIN }) => {
            if (resource === 'executionStats') {
                if (COIN === rejectedStatsCoin) return Promise.reject(new Error('no answer'));
                return Promise.resolve(EXECUTION_STATS[COIN]);
            }
            if (resource === 'executions') {
                return Promise.resolve({ data: [TABLE_ROW], total: 1 });
            }
            return Promise.reject(new Error(`Unexpected resource: ${resource}`));
        }),
    };
}

function statsReads(client) {
    return client.read.mock.calls.filter(([resource]) => resource === 'executionStats');
}

function tableReads(client) {
    return client.read.mock.calls.filter(([resource]) => resource === 'executions');
}

function renderExecutions({ client, coin = null }) {
    return render(
        <ListPage
            coin={coin ?? undefined}
            network="testnet"
            path="executions"
            client={client}
            pageConfig={EXECUTIONS_CONFIG}
        />,
    );
}

beforeEach(() => {
    localStorage.clear();
    vi.mocked(loadExecutionsLanding).mockClear();
});

afterEach(cleanup);

describe('executions landing page', () => {
    it.each([
        {
            label: 'network',
            coin: null,
            listSub: '185 executions, newest first, every chain',
            tableReadCount: 3,
        },
        {
            label: 'chain',
            coin: 'TDOGE',
            listSub: '75 executions, newest first',
            tableReadCount: 1,
        },
    ])('renders the landing before the table on the $label view', async ({
        coin,
        listSub,
        tableReadCount,
    }) => {
        const client = fixtureClient();
        renderExecutions({ client, coin });

        const table = await screen.findByRole('table');
        const methods = await screen.findByRole('heading', { level: 3, name: 'Busiest methods' });
        const tiles = screen.getByRole('region', { name: 'Execution statistics' });
        const listHeading = screen.getByRole('heading', { level: 2, name: 'All executions' });

        for (const label of ['Executions', 'Last 24 hours', 'Success rate', 'Gas used']) {
            expect(within(tiles).getByText(label)).toBeTruthy();
        }
        expect(tiles.compareDocumentPosition(methods) & Node.DOCUMENT_POSITION_FOLLOWING)
            .not.toBe(0);
        expect(methods.compareDocumentPosition(listHeading) & Node.DOCUMENT_POSITION_FOLLOWING)
            .not.toBe(0);
        expect(listHeading.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING)
            .not.toBe(0);
        expect(screen.getByText(listSub)).toBeTruthy();
        expect(screen.queryByText(/needs new endpoint/i)).toBeNull();
        expect(loadExecutionsLanding).toHaveBeenCalledTimes(1);
        expect(statsReads(client)).toHaveLength(3);
        expect(statsReads(client).map(([, { COIN }]) => COIN).sort()).toEqual(
            [...TESTNET_COINS].sort(),
        );
        expect(tableReads(client)).toHaveLength(tableReadCount);

        if (coin === 'TDOGE') {
            expect(tiles.children[0].children[1].textContent).toBe('75');
            expect(within(tiles).getByText('185 across testnet')).toBeTruthy();
        }
    });

    it('keeps answered figures and the table when Litecoin does not answer', async () => {
        const client = fixtureClient({ rejectedStatsCoin: 'TLTC' });
        renderExecutions({ client });

        expect(await screen.findByText(
            'These figures leave out Litecoin, which did not answer.',
        )).toBeTruthy();
        expect(screen.getByRole('region', { name: 'Execution statistics' })).toBeTruthy();
        expect(screen.getByRole('heading', { level: 3, name: 'Busiest methods' })).toBeTruthy();
        expect(screen.getByRole('table')).toBeTruthy();
        expect(screen.getByText('Newest first, every chain')).toBeTruthy();
        expect(statsReads(client)).toHaveLength(3);
        expect(screen.queryByText(/needs new endpoint/i)).toBeNull();
    });

    it('uses count-free subtitles while loading, after failure, or without a count', () => {
        expect(executionsLanding.listSub({
            coins: TESTNET_COINS,
            data: null,
        })).toBe('Newest first, every chain');
        expect(executionsLanding.listSub({
            coins: TESTNET_COINS,
            data: { unavailable: ['Litecoin'], total: { value: 178 } },
        })).toBe('Newest first, every chain');
        expect(executionsLanding.listSub({
            coins: ['TDOGE'],
            data: { unavailable: [], total: { value: null } },
        })).toBe('Newest first');
    });

    it('shows four busy loading tiles and only a muted line on landing error', () => {
        const view = render(
            <Body data={null} error={null} network="testnet" coin={null} coins={TESTNET_COINS} />,
        );

        const tiles = screen.getByRole('region', { name: 'Execution statistics' });
        expect(tiles.getAttribute('aria-busy')).toBe('true');
        expect(within(tiles).getAllByText('Loading')).toHaveLength(4);

        view.rerender(
            <Body
                data={null}
                error={new Error('failed')}
                network="testnet"
                coin={null}
                coins={TESTNET_COINS}
            />,
        );
        expect(screen.getByText('Execution figures are unavailable right now.')).toBeTruthy();
        expect(screen.queryByRole('region', { name: 'Execution statistics' })).toBeNull();
    });

    it('renders every null or counting section as still counting', () => {
        render(
            <Body
                error={null}
                network="testnet"
                coin="TDOGE"
                coins={['TDOGE']}
                data={{
                    chains: TESTNET_COINS.map((one) => ({ coin: one, total: null })),
                    unavailable: [],
                    counting: [
                        'total',
                        'recent',
                        'by_status',
                        'gas',
                        'methods',
                    ],
                    total: null,
                    recent: null,
                    status: null,
                    gas: null,
                    methods: null,
                }}
            />,
        );

        expect(screen.getAllByText('Still counting')).toHaveLength(5);
        expect(screen.getByRole('heading', { level: 3, name: 'Busiest methods' })).toBeTruthy();
        expect(screen.queryByText('0')).toBeNull();
        expect(screen.queryByText('–')).toBeNull();
        expect(screen.queryByText(/unavailable right now/i)).toBeNull();
    });

    it('passes null sections and counting markers through the stats merge', () => {
        const pending = {
            ...EXECUTION_STATS.TDOGE,
            counting: ['total', 'recent', 'by_status', 'gas', 'methods'],
            total: null,
            recent: null,
            by_status: null,
            gas: null,
            callers: null,
            constructor_calls: null,
            methods: null,
        };
        const result = mergeExecutionsLanding({
            network: 'testnet',
            coin: 'TDOGE',
            coins: ['TDOGE'],
            reads: TESTNET_COINS.map((one) => ({
                coin: one,
                stats: one === 'TDOGE' ? pending : EXECUTION_STATS[one],
            })),
        });

        expect(result.counting).toEqual(pending.counting);
        expect(result.total.value).toBeNull();
        expect(result.recent).toBeNull();
        expect(result.status).toBeNull();
        expect(result.gas).toBeNull();
        expect(result.methods).toBeNull();

        render(
            <Body
                data={result}
                error={null}
                network="testnet"
                coin="TDOGE"
                coins={['TDOGE']}
            />,
        );
        expect(screen.getAllByText('Still counting')).toHaveLength(5);
    });
});
