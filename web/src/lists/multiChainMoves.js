// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { onChain } from './onChain.js';
import { API_LIMIT_MAX, readChainWindow } from './chainWindow.js';
import { keysetCursor, keysetKey, positionKey } from './keysetLists.js';
import {
    chainPageCount,
    cursorReach,
    edgeKeys,
    keyReader,
    lastPageRows,
    selectPage,
} from './multiChainCursor.js';

// A merged row stands for its whole position: a send's legs or one grouped row.
const POSITION_ROWS = Symbol('positionRows');

function totalOf(values) {
    return values.reduce((sum, value) => sum + value, 0);
}

// Read each chain's window for a move, tagging rows with their chain before the
// list's own row mapping so a merged row always knows where it came from.
export async function readMoveWindows({ read, resource, coins, plan, known, mapRows, cursor }) {
    const windows = await Promise.all(coins.map((coin, index) => readChainWindow({
        read,
        endpoint: resource,
        coin,
        start: plan.starts[index],
        count: plan.counts[index],
        total: known?.[index],
        positionKey: positionKey(resource),
        keyAt: keysetKey(resource) ? keyReader(cursor?.keys?.[index]) : undefined,
        mapRows: (rows) => {
            const taggedRows = rows.map((row) => onChain(row, coin));
            return typeof mapRows === 'function' ? mapRows(taggedRows) : taggedRows;
        },
    })));
    if (windows.some(({ unreachable }) => unreachable)) {
        const error = new Error('This page sits deeper than the API serves from either end');
        error.code = 'PAGE_TOO_DEEP';
        throw error;
    }
    return windows;
}

// One merge row per position, carrying every row of that position to show.
export function positionWindows(coins, windows) {
    return coins.map((coin, index) => ({
        coin,
        rows: windows[index].units.map((unit) => ({ ...unit[0], [POSITION_ROWS]: unit })),
    }));
}

export function shownRows(rows) {
    return rows.flatMap((row) => row[POSITION_ROWS] ?? [row]);
}

function windowKeys({ resource, plan, windows, cursor, starts, counts }) {
    const field = keysetKey(resource);
    if (!field) return undefined;
    return windows.map(({ units }, index) => {
        const known = { ...cursor?.keys?.[index] };
        units.forEach((unit, offset) => {
            known[plan.starts[index] + offset] = keysetCursor(resource, unit[0]);
        });
        return edgeKeys(known, starts[index], counts[index]);
    });
}

// Build the cursor for the page just chosen. A page kept from the oldest end
// starts where its windows ended, less the positions each chain put on it.
export function cursorAfter({ move, cursor, key, plan, selected, totals, size, resource, windows }) {
    const starts = plan.keep === 'oldest'
        ? plan.starts.map((start, index) => (
            (move === 'last' ? totals[index] : start + plan.counts[index])
            - selected.counts[index]
        ))
        : plan.starts;
    const page = {
        current: cursor?.page,
        first: 1,
        last: chainPageCount(totals, size),
        next: (cursor?.page ?? 0) + 1,
        previous: Math.max(1, (cursor?.page ?? 2) - 1),
    }[move];
    const keys = windowKeys({ resource, plan, windows, cursor, starts, counts: selected.counts });
    return { counts: selected.counts, key, page, size, starts, totals, ...(keys ? { keys } : {}) };
}

// Merge the windows and pick the page for a move, as the result the loader returns.
export function pageFromWindows({ move, cursor, key, plan, windows, coins, merge, size, resource, exact }) {
    const totals = windows.map(({ total }, index) => total ?? cursor?.totals?.[index] ?? 0);
    const available = totalOf(windows.map(({ units }) => units.length));
    const take = move === 'last' ? lastPageRows(totals, size) : Math.min(size, available);
    const selected = selectPage(positionWindows(coins, windows), take, plan.keep, merge, {
        keepPicked: exact === false && move === 'first',
    });
    const nextCursor = cursorAfter({ move, cursor, key, plan, selected, totals, size, resource, windows });
    return {
        ...cursorReach(nextCursor),
        cursor: nextCursor,
        page: nextCursor.page,
        pages: chainPageCount(totals, size),
        rows: shownRows(selected.rows),
        total: totalOf(totals),
    };
}

// A list merged on a field its API does not sort by (markets by last_updated)
// cannot page by per-chain positions. While every chain fits in one read, page
// the whole merged list instead: one read per chain, exact on every page.
export function wholeListFits(cursor) {
    return Boolean(cursor) && cursor.totals.every((total) => total <= API_LIMIT_MAX);
}

export async function wholeListPage({ move, cursor, key, coins, merge, size, read, resource, mapRows }) {
    const plan = {
        keep: 'newest',
        starts: coins.map(() => 0),
        counts: coins.map(() => API_LIMIT_MAX),
    };
    const windows = await readMoveWindows({
        read, resource, coins, plan, known: cursor.totals, mapRows, cursor: null,
    });
    const totals = windows.map(({ total }, index) => total ?? cursor.totals[index]);
    const pages = chainPageCount(totals, size);
    const target = {
        current: cursor.page, next: cursor.page + 1, previous: cursor.page - 1, last: pages,
    }[move];
    const page = Math.min(Math.max(1, target), pages);
    const merged = merge(positionWindows(coins, windows));
    const above = merged.slice(0, (page - 1) * size);
    const onPage = merged.slice((page - 1) * size, page * size);
    const count = (rows, coin) => rows.filter((row) => row.coin === coin).length;
    const nextCursor = {
        counts: coins.map((coin) => count(onPage, coin)),
        key, page, size,
        starts: coins.map((coin) => count(above, coin)),
        totals,
    };
    return {
        ...cursorReach(nextCursor),
        cursor: nextCursor,
        page,
        pages,
        rows: shownRows(onPage),
        total: totalOf(totals),
    };
}
