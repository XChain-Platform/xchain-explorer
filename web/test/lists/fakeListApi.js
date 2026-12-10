// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

// A list API that pages like the real one: limit (clamped to 100) positions at
// offset (page-1)*limit, PAGE_TOO_DEEP past offset 100,000, sortorder=asc, and
// before/after key bounds on keyset lists. Rows are made on demand.

// One chain's list. `key` names a keyset list's unique falling integer field;
// `legs(index)` gives a multi-row list's rows per position (legs stay ascending).
export function chainList(coin, total, rowAt, { key, legs } = {}) {
    const bareAt = (index) => ({ id: `${coin}:${index}`, ...rowAt(index) });
    const rowsAt = (index) => {
        if (!legs) return [bareAt(index)];
        return Array.from({ length: legs(index) }, (_, leg) => ({
            ...bareAt(index), id: `${coin}:${index}:${leg}`, leg,
        }));
    };
    return { coin, total, key, bareAt, rowsAt, rowAt: (index) => ({ ...bareAt(index), coin }) };
}

function refuse(code) {
    const error = new Error('Request failed with status 400');
    error.status = 400;
    error.body = { code };
    throw error;
}

// The first position whose key is below `bound` (keys fall with position).
function firstBelow(list, bound) {
    let low = 0;
    let high = list.total;
    while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (Number(list.bareAt(middle)[list.key]) < bound) high = middle;
        else low = middle + 1;
    }
    return low;
}

function keysetPositions(list, query, limit) {
    if (!list.key) refuse('CURSOR_UNSUPPORTED');
    if (query.before !== undefined && query.after !== undefined) refuse('INVALID_CURSOR');
    const bound = Number(query.before ?? query.after);
    if (!Number.isSafeInteger(bound) || bound < 0) refuse('INVALID_CURSOR');
    if (query.before !== undefined) {
        const from = firstBelow(list, bound);
        return Array.from({ length: Math.max(0, Math.min(limit, list.total - from)) }, (_, i) => from + i);
    }
    const end = firstBelow(list, bound + 1);
    const from = Math.max(0, end - limit);
    return Array.from({ length: end - from }, (_, i) => from + i);
}

function offsetPositions(list, query, limit) {
    const offset = (Number(query.page ?? 1) - 1) * limit;
    if (offset > 100000) refuse('PAGE_TOO_DEEP');
    const ascending = String(query.sortorder ?? 'desc').toLowerCase() === 'asc';
    const count = Math.max(0, Math.min(limit, list.total - offset));
    return Array.from({ length: count }, (_, index) => (
        ascending ? list.total - 1 - offset - index : offset + index
    ));
}

export function fakeListApi(lists) {
    const byCoin = new Map(lists.map((list) => [list.coin, list]));
    const reads = [];

    async function read(endpoint, params, { query = {} } = {}) {
        const list = byCoin.get(params.COIN);
        reads.push({ coin: params.COIN, endpoint, query });
        const limit = Math.min(100, Math.max(1, Number(query.limit ?? 10)));
        const keyset = query.before !== undefined || query.after !== undefined;
        const positions = keyset ? keysetPositions(list, query, limit) : offsetPositions(list, query, limit);
        return { data: positions.flatMap((position) => list.rowsAt(position)), total: list.total };
    }

    return { read, reads };
}

// Rows newest first whose timestamp and block both tie inside a chain and
// across chains, so whole ties fall to chain order and then each chain's order.
export function timedRows(step, start = 2_000_000_000) {
    return (index) => ({
        block_index: start - 1_000_000_000 - Math.floor(index * step),
        timestamp: start - Math.floor(index * step),
    });
}

// The merged order the explorer uses: newest timestamp, then highest block,
// then chain order, then each chain's own order.
export function mergedList(lists) {
    const rows = lists.flatMap((list, chain) => (
        Array.from({ length: list.total }, (_, index) => ({ chain, index, row: list.rowAt(index) }))
    ));
    rows.sort((left, right) => (
        Number(right.row.timestamp) - Number(left.row.timestamp)
        || Number(right.row.block_index) - Number(left.row.block_index)
        || left.chain - right.chain
        || left.index - right.index
    ));
    return rows.map(({ row }) => row.id);
}
