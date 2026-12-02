/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { describe, expect, it, vi } from 'vitest';

import endpoints from '../../src/api/endpoints.json';
import {
    NETWORK_CACHE_MS,
    TAB_COUNT_CACHE_MS,
    createApiClient,
} from '../../src/api/client.js';

function response(status, body, headers = {}) {
    return {
        status,
        ok: status >= 200 && status < 300,
        headers: new Headers(headers),
        json: vi.fn().mockResolvedValue(body),
    };
}

function setup(fetch, now = () => 0) {
    const sleep = vi.fn().mockResolvedValue(undefined);
    return { client: createApiClient({ fetch, sleep, now }), sleep };
}

describe('API client', () => {
    it('contains every fixed request-plan endpoint and both exceptions', () => {
        expect(endpoints).toEqual({
            network: '/{COIN}/api/network',
            blocks: '/{COIN}/api/blocks',
            actions: '/{COIN}/api/actions',
            history: '/{COIN}/api/history',
            sends: '/{COIN}/api/sends',
            mints: '/{COIN}/api/mints',
            issues: '/{COIN}/api/issues',
            token: '/{COIN}/api/token/{QUERY}',
            tokenHistory: '/{COIN}/api/history/{QUERY}/token',
            tokenHolders: '/{COIN}/api/holders/{QUERY}',
            tokenMints: '/{COIN}/api/mints/{QUERY}/token',
            tokenSends: '/{COIN}/api/sends/{QUERY}/token',
            tokenIssues: '/{COIN}/api/issues/{QUERY}/token',
            tokenFees: '/{COIN}/api/fees/{QUERY}/token',
            tokenOrders: '/{COIN}/api/orders/{QUERY}/token',
            tokenBridgeTransfers: '/{COIN}/api/bridge-transfers/{TICK}',
            tokenMarkets: '/{COIN}/api/markets/{TICK}',
            tokenAirdrops: '/{COIN}/api/airdrops/{QUERY}/token',
            tokenCallbacks: '/{COIN}/api/callbacks/{QUERY}/token',
            tokenDestroys: '/{COIN}/api/destroys/{QUERY}/token',
            tokenDispensers: '/{COIN}/api/dispensers/{QUERY}/token',
            tokenDispenses: '/{COIN}/api/dispenses/{QUERY}/token',
            tokenDividends: '/{COIN}/api/dividends/{QUERY}/token',
            tokenFiles: '/{COIN}/api/files/{QUERY}/token',
            tokenOrderMatches: '/{COIN}/api/order_matches/{QUERY}/token',
            tokenSwaps: '/{COIN}/api/swaps/{QUERY}/token',
            tokenSwapMatches: '/{COIN}/api/swap_matches/{QUERY}/token',
            tokenSleeps: '/{COIN}/api/sleeps/{QUERY}/token',
            tokenLinks: '/{COIN}/api/links/{QUERY}/token',
            tokenPrices: '/{COIN}/api/prices/{QUERY}/token',
            tokenSubtokens: '/{COIN}/api/tokens/{QUERY}/subtoken',
            address: '/{COIN}/api/address/{QUERY}',
            addressBalances: '/{COIN}/api/balances/{QUERY}',
            addressHistory: '/{COIN}/api/history/{QUERY}/address',
            addressDebits: '/{COIN}/api/debits/{QUERY}/address',
            addressCredits: '/{COIN}/api/credits/{QUERY}/address',
            addressFees: '/{COIN}/api/fees/{QUERY}/address',
            addressExecutions: '/{COIN}/api/executions/{QUERY}/address',
            addressSends: '/{COIN}/api/sends/{QUERY}/address',
            addressEscrows: '/{COIN}/api/escrows/{QUERY}/address',
            addressMints: '/{COIN}/api/mints/{QUERY}/address',
            addressIssues: '/{COIN}/api/issues/{QUERY}/address',
            addressBatches: '/{COIN}/api/batches/{QUERY}/address',
            addressDividends: '/{COIN}/api/dividends/{QUERY}/address',
            addressDispensers: '/{COIN}/api/dispensers/{QUERY}/address',
            addressOrders: '/{COIN}/api/orders/{QUERY}/address',
            addressDestroys: '/{COIN}/api/destroys/{QUERY}/address',
            addressDispenses: '/{COIN}/api/dispenses/{QUERY}/address',
            addressMessages: '/{COIN}/api/messages/{QUERY}/address',
            addressAirdrops: '/{COIN}/api/airdrops/{QUERY}/address',
            addressBroadcasts: '/{COIN}/api/broadcasts/{QUERY}/address',
            addressLinks: '/{COIN}/api/links/{QUERY}/address',
            addressLists: '/{COIN}/api/lists/{QUERY}/address',
            addressStakes: '/{COIN}/api/stakes/{QUERY}/address',
            addressDelegations: '/{COIN}/api/delegations/{QUERY}/address',
            addressRewards: '/{COIN}/api/rewards/{QUERY}/address',
            addressOrderMatches: '/{COIN}/api/order_matches/{QUERY}/address',
            addressSleeps: '/{COIN}/api/sleeps/{QUERY}/address',
            addressSwaps: '/{COIN}/api/swaps/{QUERY}/address',
            addressVotes: '/{COIN}/api/votes/{QUERY}/address',
            addressContracts: '/{COIN}/api/contracts/{QUERY}/address',
            addressCallbacks: '/{COIN}/api/callbacks/{QUERY}/address',
            addressSweeps: '/{COIN}/api/sweeps/{QUERY}/address',
            addressFiles: '/{COIN}/api/files/{QUERY}/address',
            addressAddresses: '/{COIN}/api/addresses/{QUERY}/address',
            transaction: '/{COIN}/api/transaction/{HASH}/tx_hash',
            action: '/{COIN}/api/action/{INDEX}',
            actionProof: '/{COIN}/api/proof/action/{INDEX}',
            search: '/{COIN}/api/search/{QUERY}',
            typedSearch: '/{COIN}/api/search/{QUERY}/{TYPE}',
            fileRaw: '/{COIN}/api/file/{INDEX}/raw',
            exceptions: {
                icon: '/icon/{BASE}/{network}/{tick}.png',
                relay: '/relay',
            },
        });
    });

    it('refuses a coin traversal and encodes a tick traversal', async () => {
        const fetch = vi.fn();
        const { client } = setup(fetch);

        await expect(client.read('token', { COIN: '../x', QUERY: 'SAFE' }))
            .rejects.toBeInstanceOf(RangeError);
        expect(client.url('tokenMarkets', { COIN: 'TBTC', TICK: '../x' }))
            .toBe('/TBTC/api/markets/..%2Fx');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('retries once after Retry-After and clamps the delay', async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(response(503, { busy: true }, { 'Retry-After': '20' }))
            .mockResolvedValueOnce(response(200, { ready: true }));
        const { client, sleep } = setup(fetch);

        await expect(client.read('network', { COIN: 'TBTC' }))
            .resolves.toEqual({ ready: true });
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(sleep).toHaveBeenCalledWith(10_000);
    });

    it('deduplicates identical in-flight reads', async () => {
        let answer;
        const fetch = vi.fn(() => new Promise((resolve) => { answer = resolve; }));
        const { client } = setup(fetch);
        const params = { COIN: 'TBTC', QUERY: 'XCHAIN' };

        const first = client.read('token', params);
        const second = client.read('token', params);
        answer(response(200, { tick: 'XCHAIN' }));

        await expect(Promise.all([first, second])).resolves.toEqual([
            { tick: 'XCHAIN' },
            { tick: 'XCHAIN' },
        ]);
        expect(fetch).toHaveBeenCalledOnce();
    });

    it('expires the thirty-second network cache', async () => {
        let clock = 0;
        const fetch = vi.fn()
            .mockResolvedValueOnce(response(200, { block: 1 }))
            .mockResolvedValueOnce(response(200, { block: 2 }));
        const { client } = setup(fetch, () => clock);

        await expect(client.read('network', { COIN: 'TBTC' })).resolves.toEqual({ block: 1 });
        clock = NETWORK_CACHE_MS - 1;
        await expect(client.readNetwork('TBTC')).resolves.toEqual({ block: 1 });
        clock = NETWORK_CACHE_MS;
        await expect(client.read('network', { COIN: 'TBTC' })).resolves.toEqual({ block: 2 });
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('caches tab counts for sixty seconds per subject', async () => {
        let clock = 0;
        const fetch = vi.fn()
            .mockResolvedValueOnce(response(200, { total: 4 }))
            .mockResolvedValueOnce(response(200, { total: 5 }));
        const { client } = setup(fetch, () => clock);
        const params = { COIN: 'TBTC', QUERY: 'XCHAIN' };

        await client.readCount('tokenHistory', params);
        clock = TAB_COUNT_CACHE_MS - 1;
        await client.readCount('tokenHistory', params);
        clock = TAB_COUNT_CACHE_MS;
        await client.readCount('tokenHistory', params);

        expect(fetch).toHaveBeenCalledTimes(2);
        expect(fetch.mock.calls[0][0]).toBe('/TBTC/api/history/XCHAIN/token?limit=1');
    });
});
