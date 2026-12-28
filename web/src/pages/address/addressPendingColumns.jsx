// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ADDRESS_COLUMNS } from '../../lists/addressColumns.js';
import { viewCell } from '../../lists/cells.jsx';
import { PendingDetails } from '../mempool/pendingDetails.jsx';
import { PendingStatus } from '../tx/PendingTransaction.jsx';

function statusCell() {
    return {
        label: 'Status',
        key: 'pending_status',
        width: '13rem',
        render(row, index, { coin } = {}) {
            if (!row._pending) return 'Indexed';
            return <PendingStatus coin={coin} state={row} />;
        },
    };
}

function detailCell() {
    const indexed = ADDRESS_COLUMNS.history.find(({ label }) => label === 'Details');
    return {
        ...indexed,
        render(row, index, context) {
            if (!row._pending) return indexed.render(row, index, context);
            return <PendingDetails coin={context?.coin} row={row} fitted />;
        },
    };
}

function sendColumns() {
    return ADDRESS_COLUMNS.sends.map((column) => column.label !== 'Destination' ? column : {
        ...column,
        render(row, index, context = {}) {
            if(!row._pending_recipient_progress) return column.render(row, index, context);
            return (
                <a href={`/${context.coin}/tx/${encodeURIComponent(row.tx_hash)}`}>
                    {row._pending_recipient_progress}
                </a>
            );
        },
    });
}

export const ADDRESS_PENDING_COLUMNS = Object.freeze([
    statusCell(),
    ...ADDRESS_COLUMNS.history.filter(({ label }) => !['Block', 'Details'].includes(label)),
    detailCell(),
    viewCell(),
]);

export function addressPendingColumns(key) {
    if (key === 'history') return ADDRESS_PENDING_COLUMNS;
    return Object.freeze([
        statusCell(),
        ...(key === 'sends' ? sendColumns() : ADDRESS_COLUMNS[key] ?? []),
        viewCell(),
    ]);
}
