// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { CheckCircle2 } from 'lucide-react';

import {
    blockCell,
    numberCell,
    textCell,
    timeCell,
} from '../../lists/cells.jsx';
import {
    checkpointListResponse,
    nearbyCheckpointQuery,
} from './nearbyCheckpoints.js';

function checkpointTimestamp(createdAt) {
    const seconds = Number(createdAt);
    if (createdAt !== null && createdAt !== undefined && createdAt !== ''
        && Number.isFinite(seconds)) {
        return Math.floor(seconds);
    }
    const milliseconds = Date.parse(createdAt);
    return Number.isNaN(milliseconds) ? null : Math.floor(milliseconds / 1000);
}

function checkpointRows(rows) {
    return rows.map((row) => ({
        ...row,
        created_at: checkpointTimestamp(row.created_at),
    }));
}

function blockIndex(record) {
    const value = record?.block_index;
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    if (typeof value === 'string' && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) {
        return null;
    }

    const index = Number(value);
    return Number.isFinite(index) ? index : null;
}

const columns = Object.freeze([
    blockCell('Block'),
    timeCell('Time', 'created_at'),
    numberCell('Checkpoint Seq', 'checkpoint_seq'),
    blockCell('Snapshot Block', 'snapshot_block'),
    textCell('State Root', 'state_root'),
    textCell('Block Merkle Root', 'block_merkle_root'),
    numberCell('Signers', 'signer_count'),
].map(Object.freeze));

export const nearbyCheckpointsTab = Object.freeze({
    key: 'checkpoints',
    label: 'Nearby checkpoints',
    icon: CheckCircle2,
    endpoint: 'checkpointsRange',
    unpaged: true,
    query: (params, record) => nearbyCheckpointQuery(record) ?? {},
    mapResponse: checkpointListResponse,
    mapRows: checkpointRows,
    currentRow: (row, record) => {
        const rowIndex = blockIndex(row);
        const recordIndex = blockIndex(record);
        return rowIndex !== null && recordIndex !== null && rowIndex === recordIndex;
    },
    columns,
});
