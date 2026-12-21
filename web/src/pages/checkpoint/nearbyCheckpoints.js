// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export function nearbyCheckpointQuery(record, span = 25) {
    const value = record?.block_index;
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    if (typeof value === 'string' && value.trim() === '') return null;

    let blockIndex;
    try {
        blockIndex = Number(value);
    } catch {
        return null;
    }
    if (!Number.isFinite(blockIndex)) return null;

    const range = Number(span);
    return {
        from: Math.max(0, blockIndex - range),
        to: blockIndex + range,
    };
}

export function checkpointListResponse(body) {
    const rows = Array.isArray(body?.checkpoints) ? body.checkpoints : [];
    const count = body?.count;
    const total = typeof count === 'number' && Number.isFinite(count) && count >= 0
        ? count
        : rows.length;
    return { rows, total };
}

function checkpointTimestamp(createdAt) {
    const seconds = Number(createdAt);
    if (createdAt !== null && createdAt !== undefined && createdAt !== ''
        && Number.isFinite(seconds)) {
        return Math.floor(seconds);
    }
    const milliseconds = Date.parse(createdAt);
    return Number.isNaN(milliseconds) ? null : Math.floor(milliseconds / 1000);
}

export function checkpointRows(rows) {
    return rows.map((row) => ({
        ...row,
        created_at: checkpointTimestamp(row.created_at),
    }));
}
