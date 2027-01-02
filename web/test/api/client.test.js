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
    it('contains every fixed request-plan endpoint and exception', () => {
        expect(endpoints).toEqual({
            network: '/{COIN}/api/network',
            home: '/{COIN}/api/home',
            status: '/{COIN}/api/status',
            mempool: '/{COIN}/api/mempool',
            txState: '/{COIN}/api/tx_state/{HASH}',
            pending: '/{COIN}/api/pending',
            addressPending: '/{COIN}/api/pending/{ADDRESS}/address',
            blocks: '/{COIN}/api/blocks',
            blockStats: '/{COIN}/api/stats/blocks',
            actions: '/{COIN}/api/actions',
            activityStats: '/{COIN}/api/stats/activity',
            history: '/{COIN}/api/history',
            sends: '/{COIN}/api/sends',
            mints: '/{COIN}/api/mints',
            issues: '/{COIN}/api/issues',
            token: '/{COIN}/api/token/{QUERY}',
            tokenCounts: '/{COIN}/api/counts/token/{QUERY}',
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
            addressCounts: '/{COIN}/api/counts/address/{QUERY}',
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
            transactionWithPrimaryAction: '/{COIN}/api/transaction/{HASH}/tx_hash',
            action: '/{COIN}/api/action/{INDEX}',
            actionSends: '/{COIN}/api/sends/{INDEX}/action',
            actionCredits: '/{COIN}/api/credits/{INDEX}/action',
            actionDebits: '/{COIN}/api/debits/{INDEX}/action',
            actionEscrows: '/{COIN}/api/escrows/{INDEX}/action',
            actionProof: '/{COIN}/api/proof/action/{INDEX}',
            search: '/{COIN}/api/search/{QUERY}',
            typedSearch: '/{COIN}/api/search/{QUERY}/{TYPE}',
            fileRaw: '/{COIN}/api/file/{INDEX}/raw',
            addresses: '/{COIN}/api/addresses',
            addressStats: '/{COIN}/api/stats/addresses',
            airdrops: '/{COIN}/api/airdrops',
            batches: '/{COIN}/api/batches',
            broadcasts: '/{COIN}/api/broadcasts',
            callbacks: '/{COIN}/api/callbacks',
            destroys: '/{COIN}/api/destroys',
            dividends: '/{COIN}/api/dividends',
            dispensers: '/{COIN}/api/dispensers',
            dispensersAccepted: '/{COIN}/api/dispensers/accepted',
            dispenserStats: '/{COIN}/api/stats/dispensers',
            dispenses: '/{COIN}/api/dispenses',
            dispenserDispenses: '/{COIN}/api/dispenses/{QUERY}/dispenser',
            dispenserExpires: '/{COIN}/api/dispenser_expires',
            dispenserCloses: '/{COIN}/api/dispenser_closes',
            dispenserCancels: '/{COIN}/api/dispenser_cancels',
            dispenserEdits: '/{COIN}/api/dispenser_edits',
            fees: '/{COIN}/api/fees',
            files: '/{COIN}/api/files',
            links: '/{COIN}/api/links',
            lists: '/{COIN}/api/lists',
            markets: '/{COIN}/api/markets',
            marketStats: '/{COIN}/api/stats/markets',
            messages: '/{COIN}/api/messages',
            orders: '/{COIN}/api/orders',
            orderStats: '/{COIN}/api/stats/orders',
            orderMatches: '/{COIN}/api/order_matches',
            orderExpires: '/{COIN}/api/order_expires',
            swapExpires: '/{COIN}/api/swap_expires',
            orderCancels: '/{COIN}/api/order_cancels',
            orderEdits: '/{COIN}/api/order_edits',
            swapCancels: '/{COIN}/api/swap_cancels',
            swapEdits: '/{COIN}/api/swap_edits',
            contracts: '/{COIN}/api/contracts',
            contractStats: '/{COIN}/api/stats/contracts',
            contract: '/{COIN}/api/contract/{QUERY}',
            executions: '/{COIN}/api/executions',
            executionStats: '/{COIN}/api/stats/executions',
            contractExecutions: '/{COIN}/api/executions/{QUERY}/contract',
            deployChunks: '/{COIN}/api/deploy_chunks',
            execution: '/{COIN}/api/execution/{QUERY}',
            deposits: '/{COIN}/api/deposits',
            withdrawals: '/{COIN}/api/withdrawals',
            validators: '/{COIN}/api/validators',
            stakingStats: '/{COIN}/api/stats/staking',
            validator: '/{COIN}/api/validator/{QUERY}',
            stakes: '/{COIN}/api/stakes',
            contractStakes: '/{COIN}/api/contract_stakes',
            contractStakesOf: '/{COIN}/api/contract_stakes/{QUERY}/contract',
            contractEmissions: '/{COIN}/api/emissions/{QUERY}/contract',
            prices: '/{COIN}/api/prices',
            controllers: '/{COIN}/api/controllers',
            contractUnstakes: '/{COIN}/api/contract_unstakes',
            collectibles: '/{COIN}/api/collectibles',
            richList: '/{COIN}/api/rich_list/{QUERY}',
            anchors: '/{COIN}/api/anchors',
            anchor: '/{COIN}/api/anchor/{QUERY}',
            anchor_rows: '/{COIN}/api/anchor_rows/{NETWORK}/{ROW_ROOT}',
            checkpoints: '/{COIN}/api/checkpoints',
            checkpointsRange: '/{COIN}/api/checkpoints/range',
            checkpoint: '/{COIN}/api/checkpoint/{QUERY}',
            priceSnapshots: '/{COIN}/api/price_snapshots',
            priceStats: '/{COIN}/api/stats/prices',
            capabilitySnapshots: '/{COIN}/api/capability_snapshots',
            contractDelegations: '/{COIN}/api/contract_delegations',
            voteDelegations: '/{COIN}/api/vote_delegations',
            attestValidatorStats: '/{COIN}/api/attest_validator_stats',
            reorgs: '/{COIN}/api/reorgs',
            slashProposals: '/{COIN}/api/slash_proposals',
            coinpays: '/{COIN}/api/coinpays',
            coinpayObligations: '/{COIN}/api/coinpay_obligations',
            coinpayExpires: '/{COIN}/api/coinpay_expires',
            crossChainMatches: '/{COIN}/api/cross_chain_matches',
            crossChainSettlements: '/{COIN}/api/cross_chain_settlements',
            rewards: '/{COIN}/api/rewards',
            rewardStats: '/{COIN}/api/stats/rewards',
            delegations: '/{COIN}/api/delegations',
            fullNodeVerifications: '/{COIN}/api/full_node_verifications',
            unstakes: '/{COIN}/api/unstakes',
            delegationRevocations: '/{COIN}/api/delegation_revocations',
            collects: '/{COIN}/api/collects',
            slashEvents: '/{COIN}/api/slash_events',
            capabilitySlashEvents: '/{COIN}/api/capability_slash_events',
            oraclePrices: '/{COIN}/api/oracle_prices',
            validatorCapabilities: '/{COIN}/api/validator_capabilities',
            governanceProposals: '/{COIN}/api/governance_proposals',
            governanceVotes: '/{COIN}/api/governance_votes',
            governanceStats: '/{COIN}/api/stats/governance',
            peers: '/{COIN}/api/peers',
            consensusState: '/{COIN}/api/consensus_state',
            configs: '/{COIN}/api/configs',
            telemetryPings: '/{COIN}/api/telemetry_pings',
            attestations: '/{COIN}/api/attestations',
            attestation: '/{COIN}/api/attestation/{QUERY}',
            betFeeds: '/{COIN}/api/bet_feeds',
            bets: '/{COIN}/api/bets',
            feedBets: '/{COIN}/api/bets/{QUERY}/feed',
            betFeed: '/{COIN}/api/bet_feed/{QUERY}',
            oracle: '/{COIN}/api/oracle/{QUERY}',
            polls: '/{COIN}/api/polls',
            poll: '/{COIN}/api/poll/{QUERY}',
            votes: '/{COIN}/api/votes',
            pollVotes: '/{COIN}/api/votes/{QUERY}/poll',
            xcalls: '/{COIN}/api/xcalls',
            xcall: '/{COIN}/api/xcall/{QUERY}',
            sleeps: '/{COIN}/api/sleeps',
            swaps: '/{COIN}/api/swaps',
            swapMatches: '/{COIN}/api/swap_matches',
            swapStats: '/{COIN}/api/stats/swaps',
            sweeps: '/{COIN}/api/sweeps',
            tokens: '/{COIN}/api/tokens',
            tokenStats: '/{COIN}/api/stats/tokens',
            block: '/{COIN}/api/block/{QUERY}',
            dispenser: '/{COIN}/api/action/{QUERY}',
            market: '/{COIN}/api/market/{TICK1}/{TICK2}',
            marketHistory: '/{COIN}/api/market/{TICK1}/{TICK2}/history',
            marketOrders: '/{COIN}/api/market/{TICK1}/{TICK2}/orders',
            marketOrderbook: '/{COIN}/api/market/{TICK1}/{TICK2}/orderbook',
            priceHistory: '/{COIN}/api/price_history',
            blockHistory: '/{COIN}/api/history/{QUERY}/block',
            feequote: '/{COIN}/api/feequote',
            checkpointVerify: '/{COIN}/api/checkpoint/{BLOCK_INDEX}/verify',
            validatorSetProof: '/{COIN}/api/proof/validator-set',
            contractStateProof: '/{COIN}/api/proof/contract-state/{CONTRACT_INDEX}/{KEY}',
            contractCall: '/{COIN}/api/contract/{CONTRACT_INDEX}/call',
            exceptions: {
                iconDefault: '/icon/default.png',
                iconIndex: '/icon/{BASE}/{network}/index.json',
                icon: '/icon/{BASE}/{network}/{tick}.png',
                relay: '/relay',
                addressMempool: '/{COIN}/api/mempool/{QUERY}/address',
                websocket: '/{COIN}/api/websocket',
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

    it('sends an optional JSON request body with the requested method', async () => {
        const fetch = vi.fn().mockResolvedValue(response(200, { result: 'ok' }));
        const { client } = setup(fetch);

        await expect(client.read(
            'contractCall',
            { COIN: 'TBTC', CONTRACT_INDEX: 42 },
            { method: 'POST', body: { method: 'balanceOf', args: ['A'] } },
        )).resolves.toEqual({ result: 'ok' });

        expect(fetch).toHaveBeenCalledOnce();
        expect(fetch.mock.calls[0][0]).toBe('/TBTC/api/contract/42/call');
        expect(fetch.mock.calls[0][1]).toMatchObject({
            method: 'POST',
            body: JSON.stringify({ method: 'balanceOf', args: ['A'] }),
            headers: { 'Content-Type': 'application/json' },
        });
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
