// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Gift, HandCoins, Waves } from 'lucide-react';

import {
    addressCell,
    amountCell,
    blockCell,
    textCell,
    timeCell,
    tokenCell,
} from '../../lists/cells.jsx';

function columns(...definitions) {
    return Object.freeze(definitions.map(Object.freeze));
}

function escrowCell() {
    const cell = textCell('Escrows', 'orders');
    return {
        ...cell,
        render(row) {
            const values = [row.orders, row.swaps, row.dispensers]
                .filter((value) => value !== null && value !== undefined && value !== '');
            if (values.length === 0) return cell.render({ orders: null });
            return values.reduce((total, value) => total + BigInt(value), 0n).toString();
        },
    };
}

function config(path, icon, title, pageColumns, multiChain = false) {
    return Object.freeze({
        path,
        endpoint: path,
        icon,
        title,
        columns: pageColumns,
        ...(multiChain ? { multiChain: true } : {}),
    });
}

export const configs = Object.freeze([
    config('sweeps', Waves, 'Sweeps', columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        addressCell('Destination', 'destination'),
        textCell('Balances', 'balances'),
        textCell('Ownerships', 'ownerships'),
        escrowCell(),
    ), true),
    config('airdrops', Gift, 'Airdrops', columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Token', 'tick'),
        amountCell('Amount', 'amount'),
        textCell('Memo', 'memo'),
    ), true),
    config('dividends', HandCoins, 'Dividends', columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Token', 'tick'),
        tokenCell('Dividend Token', 'dividend_tick'),
        amountCell('Amount Per Unit', 'amount'),
    ), true),
]);
