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
    numberCell,
    textCell,
    timeCell,
    tokenCell,
} from '../../lists/cells.jsx';
import {
    DispensersActions,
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

function action(label, key) {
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
                {
                    href: `/${encodeURIComponent(context.coin ?? '')}/action/${encodeURIComponent(value)}`,
                },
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
        block(),
        time(),
        address('Source', 'source'),
        amountToken('Dispensing', 'give_amount', 'give_tick', 'give_coin'),
        amountToken('Cost', 'get_amount', 'get_tick', 'get_coin'),
    ], {
        multiChain: true,
        landing: {
            load: loadDispensersLanding,
            Actions: DispensersActions,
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
            action('Dispenser', 'dispenser_action_index'),
        ],
    ),
    config('dispenser_closes', 'dispenserCloses', Power, 'Dispenser Closes', [
        block(),
        time(),
        address('Address', 'dispenser_address'),
        action('Dispenser', 'dispenser_action_index'),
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
            action('Dispenser', 'dispenser_action_index'),
            text('Memo', 'memo'),
        ],
    ),
    config('dispenser_edits', 'dispenserEdits', Pencil, 'Dispenser Edits', [
        block(),
        time(),
        address('Source', 'source'),
        action('Dispenser', 'dispenser_action_index'),
        amount('Escrow', 'give_escrow'),
        time('Expiration', 'expiration'),
        number('Allow List', 'allow_list', 'action'),
        number('Block List', 'block_list', 'action'),
        text('Memo', 'memo'),
    ]),
]);
