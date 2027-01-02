// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    cleanup, render, screen, waitFor, within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { matchHref, SearchResults } from '../../src/shell/SearchResults.jsx';
import { dedupedReader, loadSearch } from '../../src/shell/searchLoad.js';

afterEach(cleanup);

const owners = {
    TBTC: 'mgassdEpzH2AuKGK9W5FZh8drWYKrpXk6D',
    TDOGE: 'ngasn6zH4aBcDeFgHiJkLmNoPqRstuzjSDW',
};

function fixtureClient() {
    const read = vi.fn(async (resource, params) => {
        if (resource === 'search') {
            if (params.COIN === 'TBTC' || params.COIN === 'TDOGE') {
                return { totals: { tokens: 1 } };
            }
            return { totals: { broadcasts: 1, contracts: 2 } };
        }
        if (resource === 'typedSearch' && params.TYPE === 'token') {
            return { data: [{
                tick: 'XCHAIN',
                description: params.COIN === 'TDOGE' ? 'XChain gas token' : null,
                owner: owners[params.COIN],
                supply: params.COIN === 'TBTC' ? '3043378.70696070' : '2526.00000000',
            }] };
        }
        if (resource === 'typedSearch' && params.TYPE === 'contract') {
            return { data: [
                {
                    action_index: '61', block_index: '4909875', meta_name: 'Playground Log',
                    meta_version: '1.0.0', snippet: 'First playground contract',
                },
                {
                    action_index: '31', block_index: '4909843', meta_name: 'Playground Log',
                    meta_version: '1.0.0', snippet: 'Second playground contract',
                },
            ] };
        }
        if (resource === 'typedSearch' && params.TYPE === 'broadcast') {
            return { data: [{
                action_index: '34', block_index: '4909857',
                message: 'xchain playground ping #1',
                source: 'tltc1q4wabcdefghijklmnopqrstuvtx509n', status: 'valid',
            }] };
        }
        if (resource === 'token') {
            return {
                info: { description: 'XChain gas token', owner: owners[params.COIN] },
                supply: { current: params.COIN === 'TBTC' ? '3043378.70696070' : '2526.00000000' },
            };
        }
        if (resource === 'tokenHolders') {
            return { data: [], total: params.COIN === 'TBTC' ? 50 : 9 };
        }
        if (resource === 'tokenMarkets') {
            return params.COIN === 'TBTC'
                ? { data: [{ id: 1, tick1: 'BTC', tick2: 'XCHAIN', tick1_price: '0', tick2_price: '0' }] }
                : { data: [{ id: 2, tick1: 'DOGE', tick2: 'XCHAIN', tick1_price: '0', tick2_price: '0' }] };
        }
        throw new Error(`Unexpected read ${resource}`);
    });
    return { read };
}

function deferred() {
    let resolve;
    const promise = new Promise((done) => { resolve = done; });
    return { promise, resolve };
}

async function flushPromises() {
    for (let count = 0; count < 10; count += 1) await Promise.resolve();
}

describe('pipelined search loading', () => {
    it.each(['broadcast', 'contract'])(
        'does not build a %s link without an action index',
        (type) => {
            expect(matchHref({ coin: 'TBTC', type, row: { action_index: null } })).toBeNull();
        },
    );

    it('preserves the legacy enrichment reads while starting work per coin', async () => {
        const client = fixtureClient();
        const result = await loadSearch({ client, network: 'testnet', query: 'XCHAIN' });
        const calls = client.read.mock.calls.map(([resource]) => resource);
        const legacyMetrics = {
            requests: 3 + 4 + (2 * 3) + 2 + 1,
            waves: 3,
        };

        expect(legacyMetrics).toEqual({ requests: 16, waves: 3 });
        expect({ requests: calls.length, waves: 3 }).toEqual(legacyMetrics);
        expect(calls.filter((resource) => resource === 'search')).toHaveLength(3);
        expect(calls.filter((resource) => resource === 'typedSearch')).toHaveLength(4);
        expect(calls.filter((resource) => resource === 'token')).toHaveLength(2);
        expect(calls.filter((resource) => resource === 'contract')).toHaveLength(2);
        expect(calls.filter((resource) => resource === 'action')).toHaveLength(1);
        expect(result.matches).toHaveLength(5);
    });

    it('starts known token enrichment without waiting for sibling summaries', async () => {
        const summaries = Object.fromEntries(['TBTC', 'TDOGE', 'TLTC'].map((coin) => [coin, deferred()]));
        const client = fixtureClient();
        client.read.mockImplementation((resource, params) => {
            if (resource === 'search') return summaries[params.COIN].promise;
            return fixtureClient().read(resource, params);
        });
        const loading = loadSearch({ client, network: 'testnet', query: 'XCHAIN' });
        await flushPromises();
        expect(client.read.mock.calls.map(([resource]) => resource)).toEqual([
            'search', 'search', 'search',
        ]);

        summaries.TBTC.resolve({ totals: { tokens: 1 } });
        await flushPromises();
        expect(client.read.mock.calls.filter(([, params]) => params.COIN === 'TBTC')
            .map(([resource]) => resource)).toEqual([
            'search', 'typedSearch', 'token', 'tokenHolders', 'tokenMarkets',
        ]);

        summaries.TDOGE.resolve({ totals: { tokens: 1 } });
        summaries.TLTC.resolve({ totals: { broadcasts: 1, contracts: 2 } });
        await loading;
    });

    it('starts each list enrichment before an unrelated list settles', async () => {
        const contractList = deferred();
        const actionList = deferred();
        const read = vi.fn(async (resource, params) => {
            if (resource === 'search') {
                return params.COIN === 'TLTC'
                    ? { totals: { broadcasts: 1, contracts: 1 } }
                    : { totals: {} };
            }
            if (resource === 'typedSearch' && params.TYPE === 'contract') return contractList.promise;
            if (resource === 'typedSearch' && params.TYPE === 'broadcast') return actionList.promise;
            if (resource === 'action') return { block_index: '2', source: 'source' };
            if (resource === 'contract') return { block_index: '3' };
            throw new Error(`Unexpected read ${resource}`);
        });
        const loading = loadSearch({ client: { read }, network: 'testnet', query: 'XCHAIN' });
        await flushPromises();
        actionList.resolve({ data: [{ action_index: '2', message: 'ping' }] });
        await flushPromises();

        expect(read.mock.calls.map(([resource]) => resource)).toContain('action');
        expect(read.mock.calls.map(([resource]) => resource)).not.toContain('contract');

        contractList.resolve({ data: [{ action_index: '3', meta_name: 'Contract' }] });
        await loading;
    });

    it('does not request action details for a search row without an action index', async () => {
        const read = vi.fn(async (resource, params) => {
            if (resource === 'search') {
                return params.COIN === 'TLTC' ? { totals: { broadcasts: 1 } } : { totals: {} };
            }
            if (resource === 'typedSearch') {
                return { data: [{ action_index: null, message: 'waiting broadcast' }] };
            }
            throw new Error(`Unexpected read ${resource}`);
        });

        await loadSearch({ client: { read }, network: 'testnet', query: 'waiting' });

        expect(read.mock.calls.filter(([resource]) => resource === 'action')).toEqual([]);

        const navigate = vi.fn();
        render(
            <SearchResults
                network="testnet"
                query="waiting"
                client={{ read }}
                navigate={navigate}
            />,
        );
        expect(await screen.findByText('“waiting broadcast”')).toBeTruthy();
        expect(navigate).not.toHaveBeenCalled();
        expect(screen.queryByRole('link', { name: '“waiting broadcast”' })).toBeNull();
    });

    it('opens an action-free transaction hash found by one chain tracker', async () => {
        const hash = 'a'.repeat(64);
        const read = vi.fn(async (resource, params) => {
            if (resource === 'search') return { totals: {} };
            if (resource === 'txState') {
                return { state: params.COIN === 'TDOGE' ? 'confirmed' : 'unknown' };
            }
            throw new Error(`Unexpected read ${resource}`);
        });
        const navigate = vi.fn();

        render(<SearchResults network="testnet" query={hash} client={{ read }} navigate={navigate} />);

        await waitFor(() => expect(navigate).toHaveBeenCalledWith(`/TDOGE/tx/${hash}`));
        expect(read.mock.calls.filter(([resource]) => resource === 'txState')).toHaveLength(3);
    });

    it('deduplicates identical reads within one page load', async () => {
        const client = { read: vi.fn(async () => ({ block_index: '1' })) };
        const read = dedupedReader(client);
        const first = read('contract', { COIN: 'TLTC', QUERY: '9' });
        const second = read('contract', { COIN: 'TLTC', QUERY: '9' });

        expect(first).toBe(second);
        await Promise.all([first, second]);
        expect(client.read).toHaveBeenCalledTimes(1);
    });

    it('does not enrich a sole token row unless its tick exactly matches the query', async () => {
        const read = vi.fn(async (resource, params) => {
            if (resource === 'search') {
                return params.COIN === 'TBTC' ? { totals: { tokens: 1 } } : { totals: {} };
            }
            if (resource === 'typedSearch') return { data: [{ tick: 'XCHAIN' }] };
            throw new Error(`Unexpected read ${resource}`);
        });

        const result = await loadSearch({ client: { read }, network: 'testnet', query: 'XCH' });

        expect(result.bestMatch).toBeNull();
        expect(read.mock.calls.map(([resource]) => resource)).toEqual([
            'search', 'search', 'search', 'typedSearch',
        ]);
    });

    it('caps contract and broadcast details globally in legacy coin order', async () => {
        const calls = [];
        const read = vi.fn(async (resource, params) => {
            calls.push({ resource, params });
            if (resource === 'search') return { totals: { broadcasts: 25, contracts: 25 } };
            if (resource === 'typedSearch') {
                const offset = params.COIN === 'BTC' ? 0 : params.COIN === 'DOGE' ? 100 : 200;
                const base = params.TYPE === 'contract' ? 1000 : 2000;
                return { data: Array.from({ length: 25 }, (_, index) => (
                    params.TYPE === 'contract'
                        ? { action_index: base + offset + index, meta_name: `contract-${offset + index}` }
                        : {
                            action_index: base + offset + index,
                            message: `broadcast-${offset + index}`,
                            status: 'valid',
                        }
                )) };
            }
            if (resource === 'contract') return { block_index: 7 };
            if (resource === 'action') return { block_index: 8, source: 'source-address' };
            throw new Error(`Unexpected read ${resource}`);
        });

        render(
            <SearchResults
                network="mainnet"
                query="cap-fixture"
                client={{ read }}
                navigate={vi.fn()}
            />,
        );
        await screen.findByRole('region', { name: 'Contracts' });

        expect(calls.filter(({ resource }) => resource === 'contract')).toHaveLength(25);
        expect(calls.filter(({ resource }) => resource === 'action')).toHaveLength(25);
        expect(calls.filter(({ resource, params }) => (
            resource === 'contract' && params.COIN !== 'BTC'
        ))).toHaveLength(0);
        expect(calls.filter(({ resource, params }) => (
            resource === 'action' && params.COIN !== 'BTC'
        ))).toHaveLength(0);
        expect(screen.getAllByRole('link', { name: 'block 7' })).toHaveLength(25);
        expect(screen.getAllByRole('link', { name: 'Block 8' })).toHaveLength(25);
    });

    it('renders the same fixture values, order, and destinations as the legacy result', async () => {
        const client = fixtureClient();
        render(
            <SearchResults
                network="testnet"
                query="XCHAIN"
                client={client}
                navigate={vi.fn()}
            />,
        );
        const best = await screen.findByRole('region', { name: 'Best match' });
        const markets = screen.getByRole('region', { name: 'Markets' });
        const contracts = screen.getByRole('region', { name: 'Contracts' });
        const broadcasts = screen.getByRole('region', { name: 'Broadcasts' });
        const addresses = screen.getByRole('region', { name: 'Addresses' });

        expect({
            bestLinks: within(best).getAllByRole('link').map((link) => link.getAttribute('href')),
            supplies: ['3,043,378.71', '2,526'].map((value) => within(best).getByText(value).textContent),
            holders: within(best).getByText('Holders, both chains').nextSibling.textContent,
            markets: within(markets).getAllByRole('link').map((link) => link.getAttribute('href')),
            contractOrder: within(contracts).getAllByRole('link').map((link) => link.textContent),
            broadcast: within(broadcasts).getByRole('link', { name: 'Block 4,909,857' }).parentElement.textContent,
            issuers: within(addresses).getAllByRole('link').map((link) => link.getAttribute('href')),
        }).toEqual({
            bestLinks: [
                '/TBTC/token/XCHAIN', '/TBTC/token/XCHAIN', '/TDOGE/token/XCHAIN', '/TBTC/market/XCHAIN/TBTC',
            ],
            supplies: ['3,043,378.71', '2,526'],
            holders: '59',
            markets: [
                '/TBTC/markets', '/TBTC/market/XCHAIN/TBTC', '/TDOGE/market/XCHAIN/TDOGE',
            ],
            contractOrder: [
                'See all',
                'Playground Log', '#61', 'block 4,909,875', 'Playground Log', '#31', 'block 4,909,843',
            ],
            broadcast: 'Block 4,909,857 · valid',
            issuers: [
                '/TBTC/addresses',
                '/TBTC/address/mgassdEpzH2AuKGK9W5FZh8drWYKrpXk6D', '/TBTC/token/XCHAIN',
                '/TDOGE/address/ngasn6zH4aBcDeFgHiJkLmNoPqRstuzjSDW', '/TDOGE/token/XCHAIN',
            ],
        });
    });
});
