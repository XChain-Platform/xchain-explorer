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

import { Fragment, createElement, useMemo, useState } from 'react';

import { ListTab } from '../../lists/ListTab.jsx';
import { columnsFor } from '../../lists/columns.js';
import { useTabCounts } from '../../lists/useTabCounts.js';
import { TabBar } from '../../parts/TabBar.jsx';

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

function dataTab(tab) {
    const endpoint = TOKEN_TAB_ENDPOINTS[tab.key];
    if (!endpoint) return tab;

    return Object.freeze({
        ...tab,
        endpoint,
        columns: columnsFor('token', tab.key),
        unpaged: tab.key === 'bridge-transfers',
    });
}

export const TOKEN_DATA_TABS = Object.freeze({
    visible: Object.freeze(TOKEN_TABS.visible.map(dataTab)),
    more: Object.freeze(TOKEN_TABS.more.map(dataTab)),
});

const ALL_DATA_TABS = Object.freeze([
    ...TOKEN_DATA_TABS.visible,
    ...TOKEN_DATA_TABS.more,
]);

function selectedPanel({ selected, overview, details, counts, responses, params, client }) {
    if (selected === 'overview') return overview;
    if (selected === 'details') return details;

    const tab = ALL_DATA_TABS.find(({ key }) => key === selected);
    if (!tab) return null;

    return createElement(ListTab, {
        id: 'token-panel',
        labelledBy: 'token-tabs',
        tab,
        subject: 'token',
        params,
        count: counts[tab.key],
        response: responses[tab.key] ?? null,
        client,
    });
}

export function TokenDataTabs({
    coin,
    tick,
    markets = [],
    client,
    overview = null,
    details = null,
}) {
    const [selected, setSelected] = useState('overview');
    const params = useMemo(() => ({ COIN: coin, QUERY: tick, TICK: tick }), [coin, tick]);
    const initialResponses = useMemo(() => ({ markets }), [markets]);
    const countState = useTabCounts({
        visible: TOKEN_DATA_TABS.visible,
        more: TOKEN_DATA_TABS.more,
        params,
        subjectKey: `token:${coin}:${tick}`,
        initialResponses,
        client,
    });
    const panel = selectedPanel({
        selected,
        overview,
        details,
        counts: countState.counts,
        responses: countState.responses,
        params,
        client,
    });

    return createElement(Fragment, null,
        createElement(TabBar, {
            id: 'token-tabs',
            panelId: 'token-panel',
            items: ALL_DATA_TABS,
            visible: TOKEN_DATA_TABS.visible.length,
            value: selected,
            onChange: setSelected,
            counts: countState.counts,
            onMoreOpen: countState.onMoreOpen,
        }),
        panel,
    );
}
