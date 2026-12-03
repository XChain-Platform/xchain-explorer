// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    ChartCandlestick,
    CircleX,
    Clock3,
    Handshake,
    Pencil,
    ShoppingCart,
} from 'lucide-react';

import {
    addressCell,
    amountCell,
    blockCell,
    numberCell,
    textCell,
    timeCell,
    tokenCell,
} from '../../lists/cells.jsx';
import { amt } from '../../parts/format.js';

function column(definition, options = {}) {
    return Object.freeze({
        ...definition,
        field: definition.key,
        ...options,
    });
}

function columns(...definitions) {
    return Object.freeze(definitions);
}

function assetField(tickKey, coinKey) {
    return (row) => row[tickKey] ?? row[coinKey];
}

function assetLink(tickKey) {
    return (_value, row, context) => {
        const tick = row[tickKey];
        return tick === null || tick === undefined || tick === ''
            ? null
            : `/${encodeURIComponent(context.coin)}/token/${encodeURIComponent(tick)}`;
    };
}

function marketName(row) {
    return `${row.tick1 ?? ''} / ${row.tick2 ?? ''}`;
}

function marketLink(_value, row, context) {
    if (!row.tick1 || !row.tick2) return null;
    return `/${encodeURIComponent(context.coin)}/market/${encodeURIComponent(row.tick1)}/${encodeURIComponent(row.tick2)}`;
}

function networkCoin(chain, network) {
    if (!chain) return null;
    if (network === 'testnet') return `T${chain}`;
    if (network === 'regtest') return `R${chain}`;
    return chain;
}

function matchOrderField(coinKey, actionKey) {
    return (row) => (
        row[coinKey] && row[actionKey]
            ? `${row[coinKey]}-${row[actionKey]}`
            : row[actionKey]
    );
}

function matchOrderLink(coinKey, actionKey) {
    return (_value, row, context) => {
        const coin = networkCoin(row[coinKey], context.network);
        const action = row[actionKey];
        if (!coin || action === null || action === undefined || action === '') return null;
        return `/${encodeURIComponent(coin)}/action/${encodeURIComponent(action)}`;
    };
}

function amountOrOwnership(amountKey, ownershipKey) {
    return (row) => Number(row[ownershipKey]) === 1 ? 'Ownership' : row[amountKey];
}

function formatAmountOrOwnership(value) {
    return value === 'Ownership' ? value : amt(value);
}

function actionLinkColumn(label, field) {
    return Object.freeze({
        label,
        field,
        format: 'int',
        link: 'action',
        numeric: true,
    });
}

function actionViewColumn() {
    return Object.freeze({
        label: 'View',
        field: 'action_index',
        format: () => 'View',
        link: 'action',
    });
}

const BLOCK = column(blockCell('Block'), {
    field: 'block_index',
    format: 'int',
    link: 'block',
    numeric: true,
});
const TIME = column(timeCell('Time', 'timestamp'), { field: 'timestamp', format: 'ago' });
const SOURCE = column(addressCell('Source', 'source'), { field: 'source', link: 'address' });

export const configs = Object.freeze([
    Object.freeze({
        path: 'markets',
        endpoint: 'markets',
        icon: ChartCandlestick,
        title: 'Markets',
        columns: columns(
            Object.freeze({ label: 'Market', field: marketName, link: marketLink }),
            column(amountCell('Last Price', 'tick1_price'), { field: 'tick1_price', format: 'amount', numeric: true }),
            column(amountCell('Ask', 'tick1_ask'), { field: 'tick1_ask', format: 'amount', numeric: true }),
            column(amountCell('Bid', 'tick1_bid'), { field: 'tick1_bid', format: 'amount', numeric: true }),
            column(amountCell('24h Volume', 'tick2_24hr_volume'), { field: 'tick2_24hr_volume', format: 'amount', numeric: true }),
            column(amountCell('24h Change', 'tick1_24hr_change'), { field: 'tick1_24hr_change', format: 'amount', numeric: true }),
            Object.freeze({ label: 'View', field: marketName, format: () => 'View', link: marketLink }),
        ),
    }),
    Object.freeze({
        path: 'orders',
        endpoint: 'orders',
        icon: ShoppingCart,
        title: 'Orders',
        columns: columns(
            BLOCK,
            TIME,
            SOURCE,
            column(tokenCell('Give Token', 'give_tick', 'give_coin'), {
                field: assetField('give_tick', 'give_coin'),
                link: assetLink('give_tick'),
            }),
            column(amountCell('Give Amount', 'give_amount'), {
                field: amountOrOwnership('give_amount', 'give_ownership'),
                format: formatAmountOrOwnership,
                numeric: true,
            }),
            column(tokenCell('Get Token', 'get_tick', 'get_coin'), {
                field: assetField('get_tick', 'get_coin'),
                link: assetLink('get_tick'),
            }),
            column(amountCell('Get Amount', 'get_amount'), {
                field: amountOrOwnership('get_amount', 'get_ownership'),
                format: formatAmountOrOwnership,
                numeric: true,
            }),
            actionViewColumn(),
        ),
    }),
    Object.freeze({
        path: 'order_matches',
        endpoint: 'orderMatches',
        icon: Handshake,
        title: 'Order Matches',
        columns: columns(
            BLOCK,
            TIME,
            Object.freeze({
                label: 'Give Order',
                field: matchOrderField('give_coin', 'give_action_index'),
                link: matchOrderLink('give_coin', 'give_action_index'),
            }),
            column(amountCell('Give Amount', 'give_amount'), {
                field: amountOrOwnership('give_amount', 'give_ownership'),
                format: formatAmountOrOwnership,
                numeric: true,
            }),
            Object.freeze({
                label: 'Get Order',
                field: matchOrderField('get_coin', 'get_action_index'),
                link: matchOrderLink('get_coin', 'get_action_index'),
            }),
            column(amountCell('Get Amount', 'get_amount'), {
                field: amountOrOwnership('get_amount', 'get_ownership'),
                format: formatAmountOrOwnership,
                numeric: true,
            }),
            column(textCell('Settlement', 'settlement_type')),
            actionViewColumn(),
        ),
    }),
    Object.freeze({
        path: 'order_expires',
        endpoint: 'orderExpires',
        icon: Clock3,
        title: 'Order Expirations',
        columns: columns(
            BLOCK,
            TIME,
            SOURCE,
            actionLinkColumn('Order', 'order_action_index'),
            actionViewColumn(),
        ),
    }),
    Object.freeze({
        path: 'order_cancels',
        endpoint: 'orderCancels',
        icon: CircleX,
        title: 'Order Cancellations',
        columns: columns(
            BLOCK,
            TIME,
            SOURCE,
            actionLinkColumn('Order', 'order_action_index'),
            column(textCell('Memo', 'memo')),
            actionViewColumn(),
        ),
    }),
    Object.freeze({
        path: 'order_edits',
        endpoint: 'orderEdits',
        icon: Pencil,
        title: 'Order Edits',
        columns: columns(
            BLOCK,
            TIME,
            SOURCE,
            actionLinkColumn('Order', 'order_action_index'),
            column(numberCell('Expiration', 'expiration'), { format: 'int', numeric: true }),
            column(textCell('Allow List', 'allow_list')),
            column(textCell('Block List', 'block_list')),
            column(textCell('Memo', 'memo')),
            actionViewColumn(),
        ),
    }),
]);
