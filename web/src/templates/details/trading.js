// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createElement, Fragment } from 'react';
import {
    ArrowLeftRight,
    ChartCandlestick,
    ChartNoAxesCombined,
    Droplets,
    GitCompareArrows,
    ListOrdered,
    ShoppingCart,
    Store,
    Users,
} from 'lucide-react';

import {
    addressCell,
    amountCell,
    blockCell,
    numberCell,
    textCell,
    timeCell,
    tokenCell,
    viewCell,
} from '../../lists/cells.jsx';
import { columnsFor } from '../../lists/columns.js';
import { amountWithToken } from '../../lists/pairValues.js';
import { pairCrossChainMatches, tradeRows } from '../../pages/market/marketTabRows.js';
import { DataTable } from '../../parts/DataTable.jsx';
import { amt, int } from '../../parts/format.js';
import { DispenserHeader } from './DispenserHeader.jsx';
import { MarketHeader } from './MarketHeader.jsx';

const DASH = '–';

function columns(...definitions) {
    return Object.freeze(definitions.map(Object.freeze));
}

function marketColumns(...definitions) {
    return Object.freeze(definitions);
}

function value(value, format = String) {
    return value === null || value === undefined || value === '' ? DASH : format(value);
}

function assetAmount(amount, tick, coin) {
    const asset = tick ?? coin;
    const quantity = value(amount, amt);
    return asset ? `${quantity} ${asset}` : quantity;
}

function percent(valueToFormat) {
    return valueToFormat === null || valueToFormat === undefined || valueToFormat === ''
        ? DASH
        : `${amt(valueToFormat, 4)}%`;
}

let activeMarketPair = Object.freeze({ tick1: '', tick2: '' });
const pairColumns = [];

function pairColumn(definition, label) {
    const column = { ...definition };
    pairColumns.push({ column, label });
    return column;
}

function marketParams(query) {
    const [tick1, tick2] = String(query ?? '').split('/');
    activeMarketPair = Object.freeze({ tick1, tick2 });
    pairColumns.forEach(({ column, label }) => {
        column.label = label(tick1, tick2);
    });
    return { TICK1: tick1, TICK2: tick2 };
}

function marketHeader(market) {
    return {
        icon: ChartCandlestick,
        title: `${value(market.tick1)} / ${value(market.tick2)} Market`,
        sub: 'Market',
        left: [
            { label: 'Last Price', value: value(market.tick1_price, amt) },
            { label: '24h High', value: value(market.tick1_24hr_high, amt) },
            { label: '24h Low', value: value(market.tick1_24hr_low, amt) },
        ],
        right: [
            { label: '24h Price', value: value(market.tick1_24hr_price, amt) },
            { label: '24h Change', value: value(market.tick1_24hr_change, amt) },
            { label: '24h Volume', value: value(market.tick1_24hr_volume, amt) },
        ],
    };
}

function sideCell() {
    return {
        label: 'Side',
        key: 'side',
        render(row) {
            const side = row.side ?? row.type;
            const positive = side === 'Buy' || side === 'Bid';
            const negative = side === 'Sell' || side === 'Ask';
            const legacySide = row.type && row.type !== side
                ? createElement('span', {
                    'aria-hidden': true,
                    style: {
                        position: 'absolute',
                        width: 1,
                        height: 1,
                        overflow: 'hidden',
                        clip: 'rect(0, 0, 0, 0)',
                    },
                }, row.type)
                : null;
            return createElement('span', {
                style: {
                    color: positive
                        ? 'var(--xc-success)'
                        : negative ? 'var(--xc-danger-fg)' : 'var(--xc-text)',
                    fontWeight: 700,
                },
            }, side ?? DASH, legacySide);
        },
    };
}

function amountAssetCell(label, amountKey, tickKey, coinKey) {
    return {
        label,
        key: amountKey,
        width: '10rem',
        render: (row) => amountWithToken(row, amountKey, tickKey, coinKey) ?? DASH,
    };
}

const orderBookColumns = marketColumns(
    pairColumn(amountCell('Price', 'price'), (_tick1, tick2) => `Price (${tick2})`),
    pairColumn(amountCell('Amount', 'amount'), (tick1) => `Amount (${tick1})`),
);

function orderBookRows(levels) {
    return (levels ?? []).map(([price, amount]) => ({ price, amount }));
}

function orderBookResponse(response) {
    const asks = orderBookRows(response?.asks);
    const bids = orderBookRows(response?.bids);
    const total = asks.length + bids.length;
    return {
        rows: total > 0 ? [{ asks, bids }] : [],
        total,
    };
}

function orderBookTables({ asks, bids }) {
    return createElement(
        Fragment,
        null,
        createElement(DataTable, {
            caption: 'Asks',
            columns: orderBookColumns,
            rows: asks,
        }),
        createElement(DataTable, {
            caption: 'Bids',
            columns: orderBookColumns,
            rows: bids,
        }),
    );
}

const orderBookTableColumn = Object.freeze({
    label: 'Order book',
    key: 'order_book',
    wrap: true,
    render: orderBookTables,
});

function crossChainRows(rows, params = activeMarketPair) {
    const tick1 = params.TICK1 ?? params.tick1;
    const tick2 = params.TICK2 ?? params.tick2;
    return pairCrossChainMatches(rows, tick1, tick2).map((row) => ({
        ...row,
        chains: `${value(row.a_chain)} / ${value(row.b_chain)}`,
        amounts: `${assetAmount(row.a_amount, row.a_tick)} / ${assetAmount(row.b_amount, row.b_tick)}`,
    }));
}

function dispenserHeader(dispenser) {
    const state = dispenser.state ?? {};
    return {
        icon: Store,
        title: `Dispenser #${value(dispenser.action_index, int)}`,
        sub: value(dispenser.action),
        left: [
            { label: 'Status', value: value(state.status ?? dispenser.status) },
            { label: 'Owner', value: value(dispenser.source) },
            { label: 'Pay-to address', value: value(dispenser.get_address) },
        ],
        right: [
            {
                label: 'Selling',
                value: assetAmount(dispenser.give_amount, dispenser.give_tick, dispenser.give_coin),
            },
            {
                label: 'Price per fill',
                value: assetAmount(dispenser.get_amount, dispenser.get_tick, dispenser.get_coin),
            },
            {
                label: 'Left in escrow',
                value: assetAmount(
                    state.give_remaining ?? dispenser.give_remaining,
                    dispenser.give_tick,
                    dispenser.give_coin,
                ),
            },
        ],
    };
}

function earnedFees(fees) {
    if (!Array.isArray(fees) || fees.length === 0) return 'None yet';
    return fees.map((fee) => assetAmount(fee.amount, fee.tick)).join(', ');
}

function publishedPairs(price) {
    if (price === null) return 'Unavailable on this node';
    const pairs = Array.isArray(price?.pairs) ? price.pairs : [];
    if (pairs.length === 0) return 'None';
    return pairs.map((pair) => `${pair.coin}/${pair.tick}/${pair.fiat}`).join(', ');
}

function oracleHeader(oracle) {
    const counts = oracle.counts ?? {};
    return {
        icon: ChartNoAxesCombined,
        title: `Oracle ${value(oracle.address)}`,
        sub: 'Per-address record with no bonding',
        left: [
            { label: 'Markets Created', value: value(oracle.total_feeds, int) },
            { label: 'Still Active', value: value(oracle.active_feeds, int) },
            { label: 'Fees Earned', value: earnedFees(oracle.fees_earned) },
        ],
        right: [
            { label: 'Resolved', value: value(counts.resolved, int) },
            { label: 'Cancelled', value: value(counts.cancelled, int) },
            { label: 'Pairs Published', value: publishedPairs(oracle.price) },
        ],
    };
}

function richListHeader(list) {
    return {
        icon: Users,
        title: `${value(list.tick)} Rich List`,
        sub: 'Supply and largest holders',
        left: [
            { label: 'Circulating supply', value: value(list.supply, amt) },
            { label: 'Maximum supply', value: value(list.max_supply, amt) },
            { label: 'Holders', value: value(list.holder_count, int) },
        ],
        right: [
            { label: 'Largest holder', value: percent(list.top_holder_percent) },
            { label: 'Top 10 holders', value: percent(list.top_ten_percent) },
            { label: 'Ranked holders', value: value(list.ranked_count, int) },
        ],
    };
}

function rankedHolders(rows) {
    return rows.map((row, index) => ({ ...row, rank: row.rank ?? index + 1 }));
}

export const configs = Object.freeze([
    Object.freeze({
        type: 'market',
        endpoint: 'market',
        params: marketParams,
        header: marketHeader,
        headerComponent: MarketHeader,
        tabs: Object.freeze([
            Object.freeze({
                key: 'trades',
                label: 'Trades',
                icon: ChartCandlestick,
                endpoint: 'marketHistory',
                mapRows: tradeRows,
                columns: marketColumns(
                    sideCell(),
                    pairColumn(amountCell('Price', 'price'), (_tick1, tick2) => `Price (${tick2})`),
                    pairColumn(amountCell('Amount', 'amount'), (tick1) => `Amount (${tick1})`),
                    pairColumn(amountCell('Total', 'total'), (_tick1, tick2) => `Total (${tick2})`),
                    timeCell('Time'),
                    viewCell(),
                ),
            }),
            Object.freeze({
                key: 'order_book',
                label: 'Order book',
                icon: ListOrdered,
                endpoint: 'marketOrderbook',
                unpaged: true,
                mapResponse: orderBookResponse,
                columns: marketColumns(orderBookTableColumn),
            }),
            Object.freeze({
                key: 'open_orders',
                label: 'Open orders',
                icon: ShoppingCart,
                endpoint: 'marketOrders',
                mapRows: tradeRows,
                columns: marketColumns(
                    sideCell(),
                    pairColumn(amountCell('Price', 'price'), (_tick1, tick2) => `Price (${tick2})`),
                    pairColumn(amountCell('Amount', 'amount'), (tick1) => `Amount (${tick1})`),
                    numberCell('Expires', 'expiration'),
                    viewCell(),
                ),
            }),
            Object.freeze({
                key: 'dispenser_sales',
                label: 'Dispenser sales',
                icon: Droplets,
                endpoint: 'tokenDispenses',
                params: ({ COIN, TICK1 }) => ({ COIN, QUERY: TICK1 }),
                columns: columns(
                    blockCell('Block'),
                    timeCell('Time'),
                    addressCell('Buyer', 'destination'),
                    amountAssetCell('Got', 'give_amount', 'give_tick', 'give_coin'),
                    amountAssetCell('Paid', 'get_amount', 'get_tick', 'get_coin'),
                    viewCell(),
                ),
            }),
            Object.freeze({
                key: 'cross_chain_orders',
                label: 'Cross-chain orders',
                icon: GitCompareArrows,
                endpoint: 'crossChainMatches',
                params: ({ COIN }) => ({ COIN }),
                query: Object.freeze({ limit: 500 }),
                unpaged: true,
                description: 'From the latest 500 cross-chain matches',
                mapRows: crossChainRows,
                columns: columns(
                    textCell('Chains', 'chains'),
                    textCell('Amounts', 'amounts'),
                    textCell('Status', 'status'),
                    timeCell('Time'),
                ),
            }),
            Object.freeze({
                key: 'swaps',
                label: 'Swaps',
                icon: ArrowLeftRight,
                endpoint: 'tokenSwaps',
                params: ({ COIN, TICK1 }) => ({ COIN, QUERY: TICK1 }),
                columns: columnsFor('token', 'swaps'),
            }),
            Object.freeze({
                key: 'holders',
                label: 'Holders',
                icon: Users,
                endpoint: 'tokenHolders',
                params: ({ COIN, TICK1 }) => ({ COIN, QUERY: TICK1 }),
                columns: columnsFor('token', 'holders'),
            }),
        ]),
    }),
    Object.freeze({
        type: 'dispenser',
        endpoint: 'action',
        params: (query) => ({ INDEX: query }),
        header: dispenserHeader,
        headerComponent: DispenserHeader,
        tabs: Object.freeze([
            Object.freeze({
                key: 'dispenses',
                label: 'Dispenses',
                icon: Droplets,
                endpoint: 'dispenserDispenses',
                params: ({ COIN, INDEX }) => ({ COIN, QUERY: INDEX }),
                columns: columns(
                    numberCell('#', 'action_index'),
                    blockCell('Block'),
                    timeCell('Time'),
                    addressCell('Destination', 'destination'),
                    amountCell('Dispensed', 'give_amount'),
                    amountCell('Paid', 'get_amount'),
                    viewCell(),
                ),
            }),
        ]),
    }),
    Object.freeze({
        type: 'oracle',
        endpoint: 'oracle',
        params: (query) => ({ QUERY: query }),
        header: oracleHeader,
        tabs: Object.freeze([
            Object.freeze({
                key: 'oracle_prices',
                label: 'Price Publishes',
                icon: ChartNoAxesCombined,
                endpoint: 'oraclePrices',
                columns: columns(
                    numberCell('#', 'id'),
                    timeCell('Time', 'block_time'),
                    textCell('Chain', 'source_chain'),
                    addressCell('Source', 'source_address'),
                    tokenCell('Token', 'tick'),
                    textCell('Fiat', 'fiat'),
                    amountCell('Value', 'value'),
                ),
            }),
            Object.freeze({
                key: 'bet_feeds',
                label: 'Markets',
                icon: ChartCandlestick,
                endpoint: 'betFeeds',
                columns: columns(
                    numberCell('#', 'action_index'),
                    blockCell('Block'),
                    timeCell('Time'),
                    addressCell('Oracle', 'source'),
                    tokenCell('Token', 'tick'),
                    textCell('Market', 'label'),
                    textCell('Status', 'feed_status'),
                    timeCell('Closes', 'deadline'),
                    viewCell(),
                ),
            }),
        ]),
    }),
    Object.freeze({
        type: 'rich_list',
        endpoint: 'richList',
        params: (query) => ({ QUERY: query }),
        header: richListHeader,
        tabs: Object.freeze([
            Object.freeze({
                key: 'holders',
                label: 'Largest Holders',
                icon: Users,
                endpoint: 'tokenHolders',
                mapRows: rankedHolders,
                columns: columns(
                    numberCell('#', 'rank'),
                    addressCell('Address', 'address'),
                    amountCell('Balance', 'amount'),
                    textCell('Share', 'percent'),
                ),
            }),
        ]),
    }),
]);
