// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    cleanup, render, screen, waitFor, within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSearch, SearchResults } from '../../src/shell/SearchResults.jsx';

afterEach(cleanup);

const owners = {
    TBTC: 'mgassdEpzH2AuKGK9W5FZh8drWYKrpXk6D',
    TDOGE: 'ngasn6zH4aBcDeFgHiJkLmNoPqRstuzjSDW',
};

function tokenRows(coin, size) {
    const exact = { tick: 'XCHAIN', description: coin === 'TDOGE' ? 'XChain gas token' : null };
    return [exact, ...Array.from({ length: size - 1 }, (_, index) => ({
        tick: `OTHER${index}`,
        description: `Other token ${index}`,
    }))];
}

function searchClient(size = 2, exact = true, {
    failedTokenCoin = null,
    supplies = {},
    totalLessTokenCoin = null,
} = {}) {
    const read = vi.fn(async (resource, params) => {
        if (resource === 'search') {
            if (params.COIN === 'TBTC' || params.COIN === 'TDOGE') {
                return { totals: { tokens: size } };
            }
            return { totals: { broadcasts: 1, contracts: 2 } };
        }
        if (resource === 'typedSearch') {
            if (params.TYPE === 'token') {
                if (params.COIN === failedTokenCoin) throw new Error('Typed token read failed');
                const rows = tokenRows(params.COIN, size);
                if (!exact) rows[0] = { tick: 'CHAIN', description: null };
                return params.COIN === totalLessTokenCoin
                    ? { data: rows }
                    : { data: rows, total: rows.length };
            }
            if (params.TYPE === 'contract') {
                return { data: [
                    {
                        action_index: '61', contract_address: 'C:LTC:61',
                        meta_name: 'Playground Log', meta_version: '1.0.0',
                        snippet: 'First playground contract',
                    },
                    {
                        action_index: '31', contract_address: 'C:LTC:31',
                        meta_name: 'Playground Log', meta_version: '1.0.0',
                        snippet: 'Second playground contract',
                    },
                ], total: 2 };
            }
            return { data: [{
                action_index: '34', message: 'xchain playground ping #1', status: 'valid',
            }], total: 1 };
        }
        if (resource === 'token') {
            return {
                info: {
                    description: params.COIN === 'TDOGE' ? 'XChain gas token' : null,
                    owner: owners[params.COIN],
                },
                supply: {
                    current: supplies[params.COIN] ?? (
                        params.COIN === 'TBTC' ? '3043378.70696070' : '2526.00000000'
                    ),
                },
            };
        }
        if (resource === 'tokenHolders') {
            return { data: [], total: params.COIN === 'TBTC' ? 50 : 9 };
        }
        if (resource === 'tokenMarkets') {
            return params.COIN === 'TBTC'
                ? { data: [{ id: 1, tick1: 'BTC', tick2: 'XCHAIN', tick1_price: '0', tick2_price: '0' }] }
                : { data: [
                    { id: 2, tick1: 'DOGE', tick2: 'XCHAIN', tick1_price: '0', tick2_price: '0' },
                    { id: 3, tick1: 'WSIXFIVEOHUP', tick2: 'XCHAIN', tick1_price: '0', tick2_price: '0' },
                ] };
        }
        if (resource === 'contract') {
            if (params.QUERY === '61') return { block_index: '4909875' };
            if (params.QUERY === '31') return { block_index: '4909843' };
            throw new Error('Contract detail query must use an action index');
        }
        if (resource === 'action') {
            return {
                block_index: '4909857',
                source: 'tltc1q4wabcdefghijklmnopqrstuvtx509n',
            };
        }
        throw new Error(`Unexpected read ${resource}`);
    });
    return { read };
}

async function renderSearch(client) {
    render(
        <SearchResults
            network="testnet"
            query="XCHAIN"
            client={client}
            navigate={vi.fn()}
        />,
    );
    await screen.findByRole('heading', { name: 'Results for “XCHAIN”' });
}

describe('search result design', () => {
    it('shows the best match and sectioned live-data results', async () => {
        const client = searchClient();
        await renderSearch(client);

        const best = screen.getByRole('region', { name: 'Best match' });
        expect(within(best).getByText('BEST MATCH · TOKEN')).toBeTruthy();
        expect(within(best).getByRole('link', { name: /Open on TBTC/ }).getAttribute('href'))
            .toBe('/TBTC/token/XCHAIN');
        expect(within(best).getByRole('link', { name: /Open on TDOGE/ }).getAttribute('href'))
            .toBe('/TDOGE/token/XCHAIN');
        expect(within(best).getByText('Holders, both chains').nextSibling.textContent).toBe('59');
        expect(within(best).getByText('3,043,378.71')).toBeTruthy();
        expect(within(best).getByText('2,526')).toBeTruthy();
        const bitcoinBadge = within(best).getByLabelText('TBTC chain');
        expect(bitcoinBadge.style.getPropertyValue('--chain-color')).toBe('#F7931A');
        expect(bitcoinBadge.firstElementChild.getAttribute('aria-hidden')).toBe('true');
        expect(within(best).getByLabelText('TDOGE chain').style.getPropertyValue('--chain-color'))
            .toBe('#C2A633');

        const markets = screen.getByRole('region', { name: 'Markets' });
        expect(within(markets).getByText('3')).toBeTruthy();
        expect(within(markets).getByRole('link', { name: 'XCHAIN / TBTC' }).getAttribute('href'))
            .toBe('/TBTC/market/XCHAIN/TBTC');
        expect(within(markets).getByRole('link', { name: 'XCHAIN / TDOGE' }).getAttribute('href'))
            .toBe('/TDOGE/market/XCHAIN/TDOGE');
        expect(within(markets).getByRole('link', { name: 'WSIXFIVEOHUP / XCHAIN' }).getAttribute('href'))
            .toBe('/TDOGE/market/WSIXFIVEOHUP/XCHAIN');

        const contracts = screen.getByRole('region', { name: 'Contracts' });
        expect(within(contracts).getByText('#61')).toBeTruthy();
        expect(within(contracts).getByText('#31')).toBeTruthy();
        expect(within(contracts).getByRole('link', { name: 'block 4,909,843' }).getAttribute('href'))
            .toBe('/TLTC/block/4909843');
        expect(within(contracts).getAllByLabelText('TLTC chain')[0]
            .style.getPropertyValue('--chain-color')).toBe('#345D9D');

        const broadcasts = screen.getByRole('region', { name: 'Broadcasts' });
        expect(within(broadcasts).getByRole('link', { name: '#34' }).parentElement.textContent)
            .toBe('Broadcast #34 from tltc1q4w…tx509n');
        expect(within(broadcasts).getByRole('link', { name: 'Block 4,909,857' }).parentElement.textContent)
            .toBe('Block 4,909,857 · valid');

        const addresses = screen.getByRole('region', { name: 'Addresses' });
        const addressLinks = within(addresses).getAllByRole('link')
            .filter((link) => link.getAttribute('title'));
        expect(addressLinks).toHaveLength(2);
        expect(addressLinks[0].textContent).toBe('mgassdEp…rpXk6D');
        expect(addressLinks[0].getAttribute('title')).toBe(owners.TBTC);
    });

    it('loads contract details by action index and shows the deployment block', async () => {
        const client = searchClient();
        await renderSearch(client);

        const contractCalls = client.read.mock.calls.filter(([resource]) => resource === 'contract');
        expect(contractCalls.map(([, params]) => params)).toEqual([
            { COIN: 'TLTC', QUERY: '61' },
            { COIN: 'TLTC', QUERY: '31' },
        ]);
        const contracts = screen.getByRole('region', { name: 'Contracts' });
        expect(within(contracts).getByText('block 4,909,875').parentElement.textContent)
            .toBe('Deployed at block 4,909,875');
    });

    it('does not show a best match for a non-exact token query', async () => {
        await renderSearch(searchClient(2, false));
        expect(screen.queryByRole('region', { name: 'Best match' })).toBeNull();
    });

    it('rounds supply half up from its decimal string', async () => {
        await renderSearch(searchClient(2, true, { supplies: { TBTC: '0.005' } }));

        const best = screen.getByRole('region', { name: 'Best match' });
        expect(within(best).getByText('0.01')).toBeTruthy();
    });

    it('keeps reads fixed when typed token rows grow', async () => {
        const small = searchClient(2);
        await renderSearch(small);
        await waitFor(() => expect(small.read).toHaveBeenCalledTimes(16));
        cleanup();

        const large = searchClient(20);
        await renderSearch(large);
        await waitFor(() => expect(large.read).toHaveBeenCalledTimes(16));
    });

    it.each([
        ['a typed token response omits its total', { totalLessTokenCoin: 'TDOGE' }, ['TBTC', 'TDOGE']],
        ['a sibling typed token response fails', { failedTokenCoin: 'TDOGE' }, ['TBTC']],
    ])('loads best-match details when %s', async (_label, faults, expectedCoins) => {
        const client = searchClient(2, true, faults);
        const result = await loadSearch({ client, network: 'testnet', query: 'XCHAIN' });
        const detailCalls = client.read.mock.calls.filter(([resource]) => (
            ['token', 'tokenHolders', 'tokenMarkets'].includes(resource)
        ));

        expect(result.bestMatch.chains.map(({ coin }) => coin)).toEqual(expectedCoins);
        expect(result.bestMatch.chains.every(({ token, holders, markets }) => (
            token.ok && holders.ok && markets.ok
        ))).toBe(true);
        expect(detailCalls).toHaveLength(expectedCoins.length * 3);
    });
});
