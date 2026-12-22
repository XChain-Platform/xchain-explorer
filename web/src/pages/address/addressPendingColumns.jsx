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
import { int } from '../../parts/format.js';

function statusCell() {
    return {
        label: 'Status',
        key: 'pending_status',
        width: '13rem',
        render(row, index, { coin } = {}) {
            if (!row._pending) return 'Indexed';
            return (
                <span>
                    Confirmed in block{' '}
                    <a href={`/${coin}/block/${encodeURIComponent(row.block_index)}`}>
                        {int(row.block_index)}
                    </a>
                </span>
            );
        },
    };
}

function detailCell() {
    const indexed = ADDRESS_COLUMNS.history.find(({ label }) => label === 'Details');
    return {
        ...indexed,
        render(row, index, context) {
            return row._pending ? row.data : indexed.render(row, index, context);
        },
    };
}

export const ADDRESS_PENDING_COLUMNS = Object.freeze([
    statusCell(),
    ...ADDRESS_COLUMNS.history.filter(({ label }) => !['Block', 'Details'].includes(label)),
    detailCell(),
    viewCell(),
]);
