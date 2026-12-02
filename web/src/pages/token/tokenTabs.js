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
import {
    Cable, ChartCandlestick, CircleGauge, CirclePlus, DollarSign, Droplets, Files,
    Flame, Gift, Hammer, HandCoins, Handshake, History, Layers3, Link, List, Moon,
    ReceiptText, Repeat2, Send, ShoppingCart, Store, Undo2, Users,
} from 'lucide-react';

import { ListTab } from '../../lists/ListTab.jsx';
import { columnsFor } from '../../lists/columns.js';
import { useTabCounts } from '../../lists/useTabCounts.js';
import { TabBar } from '../../parts/TabBar.jsx';

function tab(key, label, icon) {
    return Object.freeze(Object.defineProperty({ key, label }, 'icon', { value: icon }));
}

export const TOKEN_TABS = Object.freeze({
    visible: Object.freeze([
        tab('overview', 'Overview', CircleGauge),
        tab('details', 'Details', List),
        tab('history', 'History', History),
        tab('holders', 'Holders', Users),
        tab('mints', 'Mints', Hammer),
        tab('sends', 'Sends', Send),
        tab('issues', 'Issues', CirclePlus),
    ]),
    more: Object.freeze([
        tab('fees', 'Fees', ReceiptText),
        tab('orders', 'Orders', ShoppingCart),
        tab('bridge-transfers', 'Bridge transfers', Cable),
        tab('markets', 'Markets', ChartCandlestick),
        tab('airdrops', 'Airdrops', Gift),
        tab('callbacks', 'Callbacks', Undo2),
        tab('destroys', 'Destroys', Flame),
        tab('dispensers', 'Dispensers', Store),
        tab('dispenses', 'Dispenses', Droplets),
        tab('dividends', 'Dividends', HandCoins),
        tab('files', 'Files', Files),
        tab('order_matches', 'Order matches', Handshake),
        tab('swaps', 'Swaps', Repeat2),
        tab('swap_matches', 'Swap matches', Handshake),
        tab('sleeps', 'Sleeps', Moon),
        tab('links', 'Links', Link),
        tab('prices', 'Prices', DollarSign),
        tab('subtokens', 'Subtokens', Layers3),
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
        icon: tab.icon,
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
            value: selected,
            onChange: setSelected,
            counts: countState.counts,
            onMoreOpen: countState.onMoreOpen,
        }),
        panel,
    );
}
