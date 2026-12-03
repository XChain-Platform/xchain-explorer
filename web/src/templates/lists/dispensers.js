// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    CircleOff,
    Clock3,
    Droplets,
    Pencil,
    Power,
    Store,
} from 'lucide-react';

import {
    addressCell,
    amountCell,
    blockCell,
    numberCell,
    textCell,
    timeCell,
} from '../../lists/cells.jsx';

function column(definition, metadata = {}) {
    return Object.freeze({
        ...definition,
        field: definition.key,
        ...metadata,
    });
}

function block(label = 'Block', key = 'block_index') {
    return column(blockCell(label, key), {
        format: 'int',
        link: 'block',
        numeric: true,
    });
}

function time(label = 'Time', key = 'timestamp') {
    return column(timeCell(label, key), { format: 'ago' });
}

function address(label, key) {
    return column(addressCell(label, key), { link: 'address' });
}

function amount(label, key) {
    return column(amountCell(label, key), {
        format: 'amount',
        numeric: true,
    });
}

function number(label, key, link) {
    return column(numberCell(label, key), {
        format: 'int',
        link,
        numeric: true,
    });
}

function text(label, key) {
    return column(textCell(label, key));
}

function amountToken(label, amountKey, tokenKey, fallbackKey) {
    const definition = amountCell(label, amountKey);
    const render = (row) => {
        const shown = definition.render(row);
        const token = row[tokenKey] ?? row[fallbackKey];
        return token ? `${shown} ${token}` : shown;
    };
    return column({ ...definition, render }, {
        format: 'amount',
        numeric: true,
    });
}

function config(path, endpoint, icon, title, columns) {
    return Object.freeze({
        path,
        endpoint,
        icon,
        title,
        columns: Object.freeze(columns),
    });
}

export const configs = Object.freeze([
    config('dispensers', 'dispensers', Store, 'Dispensers', [
        block(),
        time(),
        address('Source', 'source'),
        amountToken('Dispensing', 'give_amount', 'give_tick', 'give_coin'),
        amountToken('Cost', 'get_amount', 'get_tick', 'get_coin'),
    ]),
    config('dispenses', 'dispenses', Droplets, 'Dispenses', [
        block(),
        time(),
        address('Destination', 'destination'),
        amountToken('Dispensed', 'give_amount', 'give_tick', 'give_coin'),
        amountToken('Paid', 'get_amount', 'get_tick', 'get_coin'),
    ]),
    config(
        'dispenser_expires',
        'dispenserExpires',
        Clock3,
        'Dispenser Expirations',
        [
            block(),
            time(),
            address('Source', 'source'),
            number('Dispenser', 'dispenser_action_index', 'action'),
        ],
    ),
    config('dispenser_closes', 'dispenserCloses', Power, 'Dispenser Closes', [
        block(),
        time(),
        address('Address', 'dispenser_address'),
        number('Dispenser', 'dispenser_action_index', 'action'),
        amountToken('Give', 'give_amount', 'give_tick', 'give_coin'),
        amountToken('Get', 'get_amount', 'get_tick', 'get_coin'),
        text('Reason', 'close_reason'),
    ]),
    config(
        'dispenser_cancels',
        'dispenserCancels',
        CircleOff,
        'Dispenser Cancellations',
        [
            block(),
            time(),
            address('Source', 'source'),
            number('Dispenser', 'dispenser_action_index', 'action'),
            text('Memo', 'memo'),
        ],
    ),
    config('dispenser_edits', 'dispenserEdits', Pencil, 'Dispenser Edits', [
        block(),
        time(),
        address('Source', 'source'),
        number('Dispenser', 'dispenser_action_index', 'action'),
        amount('Escrow', 'give_escrow'),
        time('Expiration', 'expiration'),
        number('Allow List', 'allow_list', 'action'),
        number('Block List', 'block_list', 'action'),
        text('Memo', 'memo'),
    ]),
]);
