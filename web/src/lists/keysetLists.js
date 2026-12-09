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
// keyed by the endpoint path segment, with the unique integer row key each bounds.
const keyed = (method, key = 'action_index') => Object.freeze({ method, key });

export const KEYSET_LISTS = Object.freeze({
    actions: keyed('getActions'),
    addresses: keyed('getAddresses'),
    batches: keyed('getBatches'),
    bet_feeds: keyed('getBetFeeds'),
    bets: keyed('getBets'),
    blocks: keyed('getBlocks', 'block_index'),
    broadcasts: keyed('getBroadcasts'),
    callbacks: keyed('getCallbacks'),
    coinpay_expires: keyed('getCoinpayExpires'),
    coinpay_obligations: keyed('getCoinpayObligations'),
    coinpays: keyed('getCoinpays'),
    commitments: keyed('getCommitments', 'block_index'),
    contracts: keyed('getContracts'),
    delegations: keyed('getDelegations'),
    deposits: keyed('getDeposits'),
    dispensers: keyed('getDispensers'),
    dispenses: keyed('getDispenses'),
    dividends: keyed('getDividends'),
    executions: keyed('getExecutions'),
    files: keyed('getFiles'),
    history: keyed('getHistory'),
    issues: keyed('getIssues'),
    links: keyed('getLinks'),
    lists: keyed('getLists'),
    messages: keyed('getMessages'),
    mints: keyed('getMints'),
    order_cancels: keyed('getOrderCancels'),
    order_edits: keyed('getOrderEdits'),
    orders: keyed('getOrders'),
    polls: keyed('getPolls'),
    price_snapshots: keyed('getPriceSnapshots', 'id'),
    prices: keyed('getPrices'),
    sleeps: keyed('getSleeps'),
    stakes: keyed('getStakes'),
    swap_cancels: keyed('getSwapCancels'),
    swap_edits: keyed('getSwapEdits'),
    swaps: keyed('getSwaps'),
    sweeps: keyed('getSweeps'),
    unstakes: keyed('getUnstakes'),
    withdrawals: keyed('getWithdrawals'),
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
    return KEYSET_LISTS[apiSegment(endpoint, known)]?.key ?? null;
}

// The row field that groups one position's rows, or null for one row a position.
export function positionKey(endpoint, known = ALL_TEMPLATES) {
    return MULTI_ROW_LISTS[apiSegment(endpoint, known)] ?? null;
}
