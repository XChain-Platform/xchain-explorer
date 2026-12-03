// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { AddressText } from '@xchain-wallet/core/ui/AddressText.jsx';
import { Box, List } from 'lucide-react';
import { createElement } from 'react';

import {
    actionCell,
    blockCell,
    detailsCell,
    numberCell,
    timeCell,
} from '../../lists/cells.jsx';
import { date, int } from '../../parts/format.js';

function hashValue(value) {
    return value == null
        ? '–'
        : createElement(AddressText, { address: String(value) });
}

function header(block) {
    return {
        icon: Box,
        title: `Block ${int(block.block_index)}`,
        sub: 'Block',
        left: [
            { label: 'Height', value: int(block.block_index) },
            { label: 'Time', value: date(block.timestamp) },
            { label: 'Actions hash', value: hashValue(block.actions_hash) },
        ],
        right: [
            { label: 'Contract hash', value: hashValue(block.contract_hash) },
            { label: 'Ledger hash', value: hashValue(block.ledger_hash) },
            { label: 'State hash', value: hashValue(block.state_hash) },
        ],
    };
}

export const configs = Object.freeze([
    Object.freeze({
        type: 'block',
        endpoint: 'block',
        params: (query) => ({ QUERY: query }),
        header,
        tabs: Object.freeze([
            Object.freeze({
                key: 'actions',
                label: 'Actions',
                icon: List,
                endpoint: 'blockHistory',
                columns: Object.freeze([
                    Object.freeze(numberCell('#', 'action_index')),
                    Object.freeze(blockCell('Block')),
                    Object.freeze(timeCell('Time')),
                    Object.freeze(actionCell('Action')),
                    Object.freeze(detailsCell('Details')),
                ]),
            }),
        ]),
    }),
]);
