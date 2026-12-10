// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    BadgeDollarSign,
    BadgeX,
    Clock3,
    Handshake,
    Pencil,
    ReceiptText,
    Repeat2,
} from 'lucide-react';
import { createElement } from 'react';

import { bridgeCoin } from '../../lists/bridgeSegments.js';
import { swapsLanding } from '../../pages/swaps/SwapsLanding.jsx';
import {
    actionCell,
    addressCell,
    amountCell,
    blockCell,
    numberCell,
    textCell,
    timeCell,
    tokenCell,
    viewCell,
} from '../../lists/cells.jsx';

const DASH = '–';

function present(value) {
    return value !== null && value !== undefined && value !== '';
}

function columns(...definitions) {
    return Object.freeze(definitions.map((definition) => Object.freeze({
        ...definition,
        field: definition.key,
    })));
}

function actionReferenceCell(label, key) {
    const cell = actionCell(label, key);
    return {
        ...cell,
        render(row, index, context = {}) {
            const value = row[key];
            if (!present(value)) return DASH;
            return createElement(
                'a',
                {
                    href: `/${encodeURIComponent(context.coin ?? '')}/action/${encodeURIComponent(value)}`,
                },
                value,
            );
        },
    };
}

function swapReferenceCell(label, coinKey, indexKey) {
    const cell = actionCell(label, indexKey);
    return {
        ...cell,
        render(row, index, context = {}) {
            const actionIndex = row[indexKey];
            if (!present(actionIndex)) return DASH;
            const chain = row[coinKey];
            const coin = bridgeCoin(context.coin, chain) ?? context.coin ?? '';
            const text = present(chain) ? `${chain}-${actionIndex}` : actionIndex;
            return createElement(
                'a',
                { href: `/${encodeURIComponent(coin)}/action/${encodeURIComponent(actionIndex)}` },
                text,
            );
        },
    };
}

function listReferenceCell(label, key) {
    const cell = numberCell(label, key);
    return {
        ...cell,
        render(row, index, context = {}) {
            const value = row[key];
            if (!present(value)) return DASH;
            if (Number(value) === 0) return 'Removed';
            return createElement(
                'a',
                {
                    href: `/${encodeURIComponent(context.coin ?? '')}/action/${encodeURIComponent(value)}`,
                },
                value,
            );
        },
    };
}

export const configs = Object.freeze([
    Object.freeze({
        path: 'swaps',
        endpoint: 'swaps',
        icon: Repeat2,
        title: 'Swaps',
        multiChain: true,
        landing: swapsLanding,
        columns: columns(
            blockCell('Block'),
            timeCell('Time'),
            addressCell('Source', 'source'),
            tokenCell('Give Token', 'give_tick', 'give_coin'),
            amountCell('Give Amount', 'give_amount'),
            tokenCell('Get Token', 'get_tick', 'get_coin'),
            amountCell('Get Amount', 'get_amount'),
        ),
    }),
    Object.freeze({
        path: 'swap_matches',
        endpoint: 'swapMatches',
        icon: Handshake,
        title: 'Swap Matches',
        multiChain: true,
        columns: columns(
            blockCell('Block'),
            timeCell('Time'),
            swapReferenceCell('Give Swap', 'give_coin', 'give_action_index'),
            swapReferenceCell('Get Swap', 'get_coin', 'get_action_index'),
        ),
    }),
    Object.freeze({
        path: 'swap_expires',
        endpoint: 'swapExpires',
        icon: Clock3,
        title: 'Swap Expirations',
        multiChain: true,
        columns: columns(
            blockCell('Block'),
            timeCell('Time'),
            addressCell('Source', 'source'),
            actionReferenceCell('Swap', 'swap_action_index'),
        ),
    }),
    Object.freeze({
        path: 'swap_cancels',
        endpoint: 'swapCancels',
        icon: BadgeX,
        title: 'Swap Cancellations',
        multiChain: true,
        columns: columns(
            blockCell('Block'),
            timeCell('Time'),
            addressCell('Source', 'source'),
            actionReferenceCell('Swap', 'swap_action_index'),
            textCell('Memo', 'memo'),
        ),
    }),
    Object.freeze({
        path: 'swap_edits',
        endpoint: 'swapEdits',
        icon: Pencil,
        title: 'Swap Edits',
        multiChain: true,
        columns: columns(
            blockCell('Block'),
            timeCell('Time'),
            addressCell('Source', 'source'),
            actionReferenceCell('Swap', 'swap_action_index'),
            timeCell('Expiration', 'expiration'),
            listReferenceCell('Allow List', 'allow_list'),
            listReferenceCell('Block List', 'block_list'),
            textCell('Memo', 'memo'),
        ),
    }),
    Object.freeze({
        path: 'coinpay_obligations',
        endpoint: 'coinpayObligations',
        icon: ReceiptText,
        title: 'Coinpay Obligations',
        columns: columns(
            blockCell('Block'),
            addressCell('Payer', 'payer_address'),
            addressCell('Payee', 'payee_address'),
            textCell('Coin', 'coin'),
            amountCell('Amount Owed', 'coin_amount'),
            timeCell('Expires', 'expiration'),
            textCell('Status', 'coinpay_status'),
            viewCell(),
        ),
    }),
    Object.freeze({
        path: 'coinpays',
        endpoint: 'coinpays',
        icon: BadgeDollarSign,
        title: 'Coinpay Settlements',
        multiChain: true,
        columns: columns(
            blockCell('Block'),
            timeCell('Time'),
            addressCell('Source', 'source'),
            actionReferenceCell('Obligation', 'obligation_action_index'),
            amountCell('Amount', 'coin_amount'),
            textCell('TXID', 'txid'),
            numberCell('Vout', 'vout'),
            viewCell(),
        ),
    }),
    Object.freeze({
        path: 'coinpay_expires',
        endpoint: 'coinpayExpires',
        icon: Clock3,
        title: 'Coinpay Expirations',
        multiChain: true,
        columns: columns(
            blockCell('Block'),
            timeCell('Time'),
            actionReferenceCell('Obligation', 'obligation_action_index'),
            viewCell(),
        ),
    }),
]);
