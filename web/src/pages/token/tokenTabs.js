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

import { Fragment, createElement, useMemo } from 'react';
import {
    Activity, ArrowLeftRight, Cable, ChartCandlestick, ChartPie, CircleGauge,
    CirclePlus, DollarSign, Droplets, Files, Flame, FolderOpen, Gift, Hammer,
    HandCoins, Handshake, History, Layers3, LayoutDashboard, Link, List, Moon,
    ReceiptText, Repeat2, Send, ShoppingCart, Store, Undo2, Users,
} from 'lucide-react';

import { ListTab } from '../../lists/ListTab.jsx';
import { columnsFor } from '../../lists/columns.js';
import { sendRows } from '../../lists/sendRows.js';
import { useTabCounts } from '../../lists/useTabCounts.js';
import { TabBar } from '../../parts/TabBar.jsx';
import { useUrlTab } from '../../shell/urlState.js';
import { tokenRouteReads } from './loadToken.js';
import styles from './token.module.css';

export const TOKEN_TAB_GROUPS = Object.freeze([
    Object.freeze({
        group: 'overview',
        groupLabel: 'Overview',
        groupIcon: LayoutDashboard,
    }),
    Object.freeze({
        group: 'activity',
        groupLabel: 'Activity',
        groupIcon: Activity,
    }),
    Object.freeze({
        group: 'trading',
        groupLabel: 'Trading',
        groupIcon: ArrowLeftRight,
    }),
    Object.freeze({
        group: 'holders-supply',
        groupLabel: 'Holders and supply',
        groupIcon: ChartPie,
    }),
    Object.freeze({
        group: 'content',
        groupLabel: 'Content',
        groupIcon: FolderOpen,
    }),
]);

const GROUPS = Object.freeze(Object.fromEntries(
    TOKEN_TAB_GROUPS.map((group) => [group.group, group]),
));

function tab(key, label, icon, group) {
    return Object.freeze(Object.defineProperty(
        { key, label, ...group },
        'icon',
        { value: icon },
    ));
}

export const TOKEN_TABS = Object.freeze({
    visible: Object.freeze([
        tab('overview', 'Overview', CircleGauge, GROUPS.overview),
        tab('details', 'Details', List, GROUPS.overview),
        tab('history', 'History', History, GROUPS.overview),
        tab('holders', 'Holders', Users, GROUPS['holders-supply']),
        tab('mints', 'Mints', Hammer, GROUPS.activity),
        tab('sends', 'Sends', Send, GROUPS.activity),
        tab('issues', 'Issues', CirclePlus, GROUPS.activity),
    ]),
    more: Object.freeze([
        tab('fees', 'Fees', ReceiptText, GROUPS.activity),
        tab('orders', 'Orders', ShoppingCart, GROUPS.trading),
        tab('bridge-transfers', 'Bridge transfers', Cable, GROUPS.activity),
        tab('markets', 'Markets', ChartCandlestick, GROUPS.trading),
        tab('airdrops', 'Airdrops', Gift, GROUPS.activity),
        tab('callbacks', 'Callbacks', Undo2, GROUPS.activity),
        tab('destroys', 'Destroys', Flame, GROUPS.activity),
        tab('dispensers', 'Dispensers', Store, GROUPS.trading),
        tab('dispenses', 'Dispenses', Droplets, GROUPS.trading),
        tab('dividends', 'Dividends', HandCoins, GROUPS['holders-supply']),
        tab('files', 'Files', Files, GROUPS.content),
        tab('order_matches', 'Order matches', Handshake, GROUPS.trading),
        tab('swaps', 'Swaps', Repeat2, GROUPS.trading),
        tab('swap_matches', 'Swap matches', Handshake, GROUPS.trading),
        tab('sleeps', 'Sleeps', Moon, GROUPS.activity),
        tab('links', 'Links', Link, GROUPS.content),
        tab('prices', 'Prices', DollarSign, GROUPS.trading),
        tab('subtokens', 'Subtokens', Layers3, GROUPS['holders-supply']),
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
        mapRows: tab.key === 'sends' ? (rows) => sendRows(rows) : undefined,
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

// The list holds token oracle prices only, never sales or the network's own price
function pricesEmpty(name) {
    return {
        emptyTitle: 'No oracle prices',
        emptyBody: createElement('span', { className: styles.anyBreak },
            `This tab lists prices a token oracle publishes for ${name}, not sales.`),
    };
}

function selectedPanel({ selected, overview, details, counts, responses, params, name, client }) {
    if (selected === 'overview') return overview;
    if (selected === 'details') return details;

    const tab = ALL_DATA_TABS.find(({ key }) => key === selected);
    if (!tab) return null;

    return createElement(ListTab, {
        id: 'token-panel',
        labelledBy: 'token-tabs',
        tab,
        subject: 'token',
        ...(tab.key === 'prices' ? pricesEmpty(name) : {}),
        params,
        count: counts[tab.key],
        response: responses[tab.key] ?? null,
        client,
        mapRows: tab.mapRows,
    });
}

export function TokenDataTabs({
    coin,
    tick,
    name = tick,
    markets = [],
    client,
    overview = null,
    details = null,
}) {
    const [selected, setSelected] = useUrlTab('overview', ALL_DATA_TABS.map(({ key }) => key));
    const countRequest = useMemo(() => tokenRouteReads(coin, tick).counts, [coin, tick]);
    const params = countRequest.params;
    const initialResponses = useMemo(() => ({ markets }), [markets]);
    const countState = useTabCounts({
        visible: TOKEN_DATA_TABS.visible,
        more: TOKEN_DATA_TABS.more,
        params,
        countsEndpoint: countRequest.endpoint,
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
        name,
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
