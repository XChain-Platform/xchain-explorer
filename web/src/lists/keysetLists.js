// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import endpoints from '../api/endpoints.json';

// The one place the explorer names which API lists page by ?before=/?after=.
// It mirrors the KEYSET_METHODS of the API plus getBlocks and getPriceSnapshots,
// keyed by the endpoint path segment, with the scalar or composite row key it bounds.
const keyed = (method, key = 'action_index') => Object.freeze({ method, key });
const composite = (...keys) => Object.freeze(keys);

export const KEYSET_ENDPOINTS = Object.freeze({
    marketHistory: keyed('getMarketHistory'),
    marketOrders: keyed('getMarketOrders'),
});

export const KEYSET_LISTS = Object.freeze({
    actions: keyed('getActions'),
    addresses: keyed('getAddresses'),
    airdrops: keyed('getAirdrops'),
    anchors: keyed('getAnchors', composite('action_index', 'section_index')),
    attestations: keyed('getAttestations'),
    attest_validator_stats: keyed('getAttestValidatorStats', 'id'),
    batches: keyed('getBatches'),
    bet_feeds: keyed('getBetFeeds'),
    bets: keyed('getBets'),
    blocks: keyed('getBlocks', 'block_index'),
    broadcasts: keyed('getBroadcasts'),
    callbacks: keyed('getCallbacks'),
    capability_snapshots: keyed('getCapabilitySnapshots', 'id'),
    capability_slash_events: keyed('getCapabilitySlashEvents', 'id'),
    checkpoints: keyed('getCheckpoints', 'block_index'),
    collects: keyed('getCollects'),
    collectibles: keyed('getCollectibles', 'id'),
    coinpay_expires: keyed('getCoinpayExpires'),
    coinpay_obligations: keyed('getCoinpayObligations'),
    coinpays: keyed('getCoinpays'),
    commitments: keyed('getCommitments', 'block_index'),
    contracts: keyed('getContracts'),
    contract_delegations: keyed('getContractDelegations'),
    contract_stakes: keyed('getContractStakes'),
    contract_unstakes: keyed('getContractUnstakes'),
    controllers: keyed('getControllers'),
    cross_chain_matches: keyed('getCrossChainMatches', 'id'),
    cross_chain_settlements: keyed('getCrossChainSettlements'),
    delegations: keyed('getDelegations'),
    deposits: keyed('getDeposits'),
    deploy_chunks: keyed('getDeployChunks'),
    destroys: keyed('getDestroys'),
    dispenser_cancels: keyed('getDispenserCancels'),
    dispenser_closes: keyed('getDispenserCloses'),
    dispenser_edits: keyed('getDispenserEdits'),
    dispenser_expires: keyed('getDispenserExpires'),
    dispensers: keyed('getDispensers'),
    dispenses: keyed('getDispenses'),
    dividends: keyed('getDividends'),
    emissions: keyed('getEmissions', 'id'),
    executions: keyed('getExecutions'),
    fees: keyed('getFees'),
    files: keyed('getFiles'),
    full_node_verifications: keyed('getFullNodeVerifications', 'id'),
    governance_proposals: keyed('getGovernanceProposals', 'id'),
    governance_votes: keyed('getGovernanceVotes', 'id'),
    holders: keyed('getHolders', composite('amount', 'cursor_address_id', 'cursor_balance_id')),
    history: keyed('getHistory'),
    issues: keyed('getIssues'),
    links: keyed('getLinks'),
    lists: keyed('getLists'),
    markets: keyed('getMarkets', 'id'),
    messages: keyed('getMessages'),
    mints: keyed('getMints'),
    order_cancels: keyed('getOrderCancels'),
    order_edits: keyed('getOrderEdits'),
    order_expires: keyed('getOrderExpires'),
    order_matches: keyed('getOrderMatches'),
    orders: keyed('getOrders'),
    polls: keyed('getPolls'),
    peers: keyed('getPeers', 'id'),
    price_snapshots: keyed('getPriceSnapshots', 'id'),
    prices: keyed('getPrices'),
    oracle_prices: keyed('getOraclePrices', 'id'),
    reorgs: keyed('getReorgs', 'id'),
    rewards: keyed('getValidatorRewards', 'id'),
    sends: keyed('getSends'),
    slash_events: keyed('getSlashEvents', 'id'),
    slash_proposals: keyed('getSlashProposals', 'id'),
    sleeps: keyed('getSleeps'),
    stakes: keyed('getStakes'),
    swap_expires: keyed('getSwapExpires'),
    swap_matches: keyed('getSwapMatches'),
    swap_cancels: keyed('getSwapCancels'),
    swap_edits: keyed('getSwapEdits'),
    swaps: keyed('getSwaps'),
    sweeps: keyed('getSweeps'),
    telemetry_pings: keyed('getTelemetryPings', 'id'),
    unstakes: keyed('getUnstakes'),
    withdrawals: keyed('getWithdrawals'),
    validator_capabilities: keyed('getValidatorCapabilities', 'id'),
    validators: keyed('getValidators'),
    vote_delegations: keyed('getVoteDelegations'),
    xcalls: keyed('getXcalls'),
    consensus_state: keyed('getConsensusState', 'id'),
    configs: keyed('getConfigs', 'id'),
    delegation_revocations: keyed('getStakeKeyRevocations'),
});

// Lists whose `limit` and `total` count actions while each action answers one
// row per leg; the rows of one position share this field.
export const MULTI_ROW_LISTS = Object.freeze({
    destroys: 'action_index',
    sends: 'action_index',
});

const { exceptions = {}, ...templates } = endpoints;
const ALL_TEMPLATES = { ...templates, ...exceptions };

function apiSegment(endpoint, known) {
    const template = known[endpoint];
    if (typeof template !== 'string') return null;
    const [, , api, segment] = template.split('/');
    return api === 'api' ? segment : null;
}

// The row field a client endpoint's list is bounded on, or null without keyset.
export function keysetKey(endpoint, known = ALL_TEMPLATES) {
    return KEYSET_ENDPOINTS[endpoint]?.key ?? KEYSET_LISTS[apiSegment(endpoint, known)]?.key ?? null;
}

export function keysetCursor(endpoint, row, known = ALL_TEMPLATES) {
    const key = keysetKey(endpoint, known);
    if (!key || !row) return null;
    if (!Array.isArray(key)) return row[key] ?? null;
    const values = key.map((field) => row[field]);
    return values.some((value) => value === null || value === undefined)
        ? null
        : JSON.stringify(values);
}

// The row field that groups one position's rows, or null for one row a position.
export function positionKey(endpoint, known = ALL_TEMPLATES) {
    return MULTI_ROW_LISTS[apiSegment(endpoint, known)] ?? null;
}
