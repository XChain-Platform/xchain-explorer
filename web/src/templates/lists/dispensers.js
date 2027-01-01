// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createElement, Fragment } from 'react';
import {
    CircleOff,
    Clock3,
    Droplets,
    Pencil,
    Power,
    Store,
} from 'lucide-react';

import {
    actionCell,
    addressCell,
    amountCell,
    blockCell,
    dispenserCostCell,
    numberCell,
    textCell,
    timeCell,
    tokenCell,
} from '../../lists/cells.jsx';
import { actionPath, dispenserPath, neverOpened } from '../../dispenser/dispenser.js';
import {
    DispensersBody,
    dispensersSub,
    loadDispensersLanding,
} from '../../pages/dispensers/DispensersLanding.jsx';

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

// Names the parent dispenser. A refused event may name something else, so it keeps the action.
function dispenser(label, key) {
    const definition = actionCell(label, key);
    return column({
        ...definition,
        render(row, index, context = {}) {
            const value = row[key];
            if (value === null || value === undefined || value === '') {
                return definition.render(row, index, context);
            }
            return createElement(
                'a',
                { href: (neverOpened(row) ? actionPath : dispenserPath)(context.coin, value) },
                definition.render(row, index, context),
            );
        },
    }, {
        format: 'int',
        link: 'action',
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
    const amountDefinition = amountCell(label, amountKey);
    const tokenDefinition = tokenCell(label, tokenKey, fallbackKey);
    const render = (row, index, context) => {
        const amount = amountDefinition.render(row, index, context);
        const token = tokenDefinition.render(row, index, context);
        return createElement(Fragment, null, amount, ' ', token);
    };
    return column({ ...amountDefinition, render }, {
        format: 'amount',
        numeric: true,
    });
}

// Gives a column room for its marks and names, and only what it needs where the list has to fit a tablet.
function sized(definition, width) {
    return Object.freeze({ ...definition, width });
}

function config(path, endpoint, icon, title, columns, options = {}) {
    return Object.freeze({
        path,
        endpoint,
        icon,
        title,
        ...options,
        columns: Object.freeze(columns),
    });
}

export const configs = Object.freeze([
    config('dispensers', 'dispensers', Store, 'Dispensers', [
        sized(block(), 'clamp(8rem, 14vw, 9rem)'),
        sized(time(), 'clamp(6.5rem, 12vw, 8rem)'),
        address('Source', 'source'),
        sized(amountToken('Dispensing', 'give_amount', 'give_tick', 'give_coin'), 'clamp(10.25rem, 20vw, 16rem)'),
        sized(dispenserCostCell(amountToken('Cost', 'get_amount', 'get_tick', 'get_coin')), 'clamp(8.25rem, 14vw, 11rem)'),
    ], {
        multiChain: true,
        landing: {
            load: loadDispensersLanding,
            Body: DispensersBody,
            listTitle: 'All dispensers',
            listSub: dispensersSub,
        },
    }),
    config('dispenses', 'dispenses', Droplets, 'Dispenses', [
        block(),
        time(),
        address('Destination', 'destination'),
        amountToken('Dispensed', 'give_amount', 'give_tick', 'give_coin'),
        amountToken('Paid', 'get_amount', 'get_tick', 'get_coin'),
    ], { multiChain: true }),
    config(
        'dispenser_expires',
        'dispenserExpires',
        Clock3,
        'Dispenser Expirations',
        [
            block(),
            time(),
            address('Source', 'source'),
            dispenser('Dispenser', 'dispenser_action_index'),
        ],
    ),
    config('dispenser_closes', 'dispenserCloses', Power, 'Dispenser Closes', [
        block(),
        time(),
        address('Address', 'dispenser_address'),
        dispenser('Dispenser', 'dispenser_action_index'),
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
            dispenser('Dispenser', 'dispenser_action_index'),
            text('Memo', 'memo'),
        ],
    ),
    config('dispenser_edits', 'dispenserEdits', Pencil, 'Dispenser Edits', [
        block(),
        time(),
        address('Source', 'source'),
        dispenser('Dispenser', 'dispenser_action_index'),
        amount('Escrow', 'give_escrow'),
        time('Expiration', 'expiration'),
        number('Allow List', 'allow_list', 'action'),
        number('Block List', 'block_list', 'action'),
        text('Memo', 'memo'),
    ]),
]);
