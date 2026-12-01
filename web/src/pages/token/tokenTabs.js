/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *********************************************************************/

export const TOKEN_TABS = Object.freeze({
    visible: Object.freeze([
        { key: 'overview', label: 'Overview' },
        { key: 'details', label: 'Details' },
        { key: 'history', label: 'History' },
        { key: 'holders', label: 'Holders' },
        { key: 'mints', label: 'Mints' },
        { key: 'sends', label: 'Sends' },
        { key: 'issues', label: 'Issues' },
    ]),
    more: Object.freeze([
        { key: 'fees', label: 'Fees' },
        { key: 'orders', label: 'Orders' },
        { key: 'bridge-transfers', label: 'Bridge transfers' },
        { key: 'markets', label: 'Markets' },
        { key: 'airdrops', label: 'Airdrops' },
        { key: 'callbacks', label: 'Callbacks' },
        { key: 'destroys', label: 'Destroys' },
        { key: 'dispensers', label: 'Dispensers' },
        { key: 'dispenses', label: 'Dispenses' },
        { key: 'dividends', label: 'Dividends' },
        { key: 'files', label: 'Files' },
        { key: 'order_matches', label: 'Order matches' },
        { key: 'swaps', label: 'Swaps' },
        { key: 'swap_matches', label: 'Swap matches' },
        { key: 'sleeps', label: 'Sleeps' },
        { key: 'links', label: 'Links' },
        { key: 'prices', label: 'Prices' },
        { key: 'subtokens', label: 'Subtokens' },
    ]),
});

export const TOKEN_TAB_ENDPOINTS = Object.freeze({
    history: 'tokenHistory',
    holders: 'tokenHolders',
    mints: 'tokenMints',
    sends: 'tokenSends',
    issues: 'tokenIssues',
    fees: 'tokenFees',
    orders: 'tokenOrders',
    'bridge-transfers': 'tokenBridgeTransfers',
    markets: 'tokenMarkets',
    airdrops: 'tokenAirdrops',
    callbacks: 'tokenCallbacks',
    destroys: 'tokenDestroys',
    dispensers: 'tokenDispensers',
    dispenses: 'tokenDispenses',
    dividends: 'tokenDividends',
    files: 'tokenFiles',
    order_matches: 'tokenOrderMatches',
    swaps: 'tokenSwaps',
    swap_matches: 'tokenSwapMatches',
    sleeps: 'tokenSleeps',
    links: 'tokenLinks',
    prices: 'tokenPrices',
    subtokens: 'tokenSubtokens',
});
