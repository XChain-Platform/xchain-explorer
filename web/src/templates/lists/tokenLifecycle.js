// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { CirclePlus, Coins, Flame, Gem, Hammer, Undo2 } from 'lucide-react';

import {
    addressCell,
    amountCell,
    blockCell,
    locksCell,
    textCell,
    timeCell,
    tokenCell,
} from '../../lists/cells.jsx';
import { tokensLanding } from '../../pages/tokens/tokensLanding.jsx';

function column(cell, field, options = {}) {
    return Object.freeze({ ...cell, ...options, field });
}

function columns(...definitions) {
    return Object.freeze(definitions);
}

function block() {
    return column(blockCell('Block'), 'block_index', { format: 'int', link: 'block' });
}

function time() {
    return column(timeCell('Time'), 'timestamp', { format: 'ago' });
}

function address(label, field) {
    return column(addressCell(label, field), field, { link: 'address' });
}

function token(label, field) {
    return column(tokenCell(label, field), field, { link: 'token' });
}

function amount(label, field) {
    return column(amountCell(label, field), field, { format: 'amount' });
}

function text(label, field) {
    return column(textCell(label, field), field);
}

const lockSummary = locksCell('Locks');

function locks() {
    return column(lockSummary, (row) => lockSummary.render(row));
}

const editionSupply = amountCell('Edition', 'supply');
const editionMaximum = amountCell('Edition', 'max_supply');

function editionValue(row) {
    const supply = editionSupply.render(row);
    if (row.max_supply === null || row.max_supply === undefined || row.max_supply === '') {
        return supply;
    }
    return `${supply} of ${editionMaximum.render(row)}`;
}

function edition() {
    return column({
        ...editionSupply,
        key: 'edition',
        render: editionValue,
    }, editionValue);
}

const collectibleMint = textCell('Mint', 'lock_mint');

function mintState(row) {
    return Number(row.lock_mint) === 1 ? 'Closed' : 'Open';
}

function mint() {
    return column({
        ...collectibleMint,
        render: mintState,
    }, mintState);
}

function config(path, icon, title, pageColumns, options = {}) {
    return Object.freeze({ path, endpoint: path, icon, title, columns: pageColumns, ...options });
}

export const configs = Object.freeze([
    config('tokens', Coins, 'Tokens', columns(
        block(),
        time(),
        token('Token', 'tick'),
        amount('Total Supply', 'supply'),
        amount('Max Supply', 'max_supply'),
        amount('Max Mint', 'max_mint'),
        locks(),
    ), { multiChain: true, landing: tokensLanding }),
    config('collectibles', Gem, 'Collectibles', columns(
        token('Token', 'tick'),
        edition(),
        mint(),
        text('Description', 'description'),
        address('Owner', 'owner'),
    ), { multiChain: true }),
    config('issues', CirclePlus, 'Issues', columns(
        block(),
        time(),
        token('Token', 'tick'),
        text('Description', 'description'),
        amount('Max Supply', 'max_supply'),
        amount('Max Mint', 'max_mint'),
        locks(),
    ), { multiChain: true }),
    config('mints', Hammer, 'Mints', columns(
        block(),
        time(),
        address('Source', 'source'),
        token('Token', 'tick'),
        amount('Amount', 'amount'),
        address('Destination', 'destination'),
    ), { multiChain: true }),
    config('destroys', Flame, 'Destroys', columns(
        block(),
        time(),
        address('Source', 'source'),
        token('Token', 'tick'),
        amount('Quantity', 'amount'),
    ), { multiChain: true }),
    config('callbacks', Undo2, 'Callbacks', columns(
        block(),
        time(),
        address('Source', 'source'),
        token('Token', 'tick'),
        token('Callback Token', 'callback_tick'),
        amount('Quantity', 'callback_amount'),
    ), { multiChain: true }),
]);
