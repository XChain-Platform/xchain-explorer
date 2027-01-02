// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createElement } from 'react';
import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';

import { actionCell, addressCell, textCell, timeCell, viewCell } from '../../lists/cells.jsx';
import { int } from '../../parts/format.js';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import { pendingDetailsCell } from './pendingDetails.jsx';
import { pageOf } from '../../links/fieldLinks.js';

export const MEMPOOL_DESCRIPTION =
    'Unconfirmed actions read from this coin\'s mempool before indexer validation.';

function titledHash(row, index, { coin } = {}) {
    if (!row.tx_hash) return '–';
    const href = pageOf('hash', row.tx_hash, coin);
    return createElement(href ? 'a' : 'span', { title: row.tx_hash, ...(href ? { href } : {}) }, row.tx_hash);
}

function mempoolStatusCell() {
    return {
        label: 'Status',
        key: 'state',
        width: '10rem',
        render(row, index, { coin } = {}) {
            if (row.state !== 'confirmed_indexing') return 'Unconfirmed';
            return createElement(
                'a',
                { href: `/${coin}/block/${encodeURIComponent(row.block_index)}` },
                `Block ${int(row.block_index)}`,
            );
        },
    };
}

export const MEMPOOL_COLUMNS = Object.freeze([
    mempoolStatusCell(),
    timeCell('Time', 'first_seen'),
    { ...actionCell('Action'), width: '8rem' },
    { ...addressCell('Source', 'source'), width: '14rem' },
    { ...pendingDetailsCell('Details'), width: undefined },
    { ...textCell('Transaction', 'tx_hash'), width: '9rem', render: titledHash },
    { ...viewCell(), width: '6rem' },
]);

function withRowCoin(column) {
    return Object.freeze({
        ...column,
        render(row, index, context = {}) {
            return column.render(row, index, { ...context, coin: row.coin });
        },
    });
}

const CHAIN_COLUMN = Object.freeze({
    label: 'Chain',
    key: 'coin',
    width: '5.5rem',
    render(row) {
        return createElement(ChainBadge, { descriptor: chainDescriptor(row.coin), size: 'sm' });
    },
});

export const ALL_CHAINS_MEMPOOL_COLUMNS = Object.freeze([
    CHAIN_COLUMN,
    ...MEMPOOL_COLUMNS.map(withRowCoin),
]);

export const MEMPOOL_SOURCE = Object.freeze({
    key: 'mempool',
    endpoint: 'mempool',
    pending: true,
    title: 'Unconfirmed Actions',
    columns: MEMPOOL_COLUMNS,
});
