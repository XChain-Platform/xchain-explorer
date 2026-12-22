// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

// Page arithmetic for an all-chains list, held as a cursor: per chain, the
// positions above the page (`starts`), on it (`counts`), and the row keys at
// its edges (`keys`), so each page turn reads one window per chain beside it.

import { chainWindowReachable } from './chainWindow.js';

function whole(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, Math.trunc(number)) : 0;
}

function sum(values) {
    return values.reduce((total, value) => total + whole(value), 0);
}

export function cursorKey(resource, coins, sortField) {
    return JSON.stringify([resource, coins, sortField ?? null]);
}

export function chainPageCount(totals, size) {
    const total = sum(totals);
    return total === 0 ? 1 : Math.ceil(total / Math.max(1, whole(size)));
}

// Name the move from the loaded page to `page`. A request more than one page
// away (a second click before the first page arrived) steps one page from the
// loaded page; without a cursor for this list and size, only page 1 is known.
export function pageMove(page, cursor, key, size) {
    if (page <= 1 || !cursor || cursor.key !== key || cursor.size !== size) return 'first';
    if (page === cursor.page) return 'current';
    if (page >= chainPageCount(cursor.totals, size)) return 'last';
    return page > cursor.page ? 'next' : 'previous';
}

// The window each chain reads for a move, and which end of the merged windows
// the page keeps: the newest rows below the cursor or the oldest rows above it.
export function moveWindows(move, cursor, size, chainCount) {
    const indexes = Array.from({ length: chainCount }, (_, index) => index);
    if (move === 'first') {
        return { keep: 'newest', starts: indexes.map(() => 0), counts: indexes.map(() => size) };
    }
    if (move === 'current') {
        // Re-read exactly the runs the page holds, so a restored page is the same.
        const counts = indexes.map((index) => whole(cursor.counts[index]));
        return { keep: 'newest', starts: indexes.map((index) => whole(cursor.starts[index])), counts };
    }
    if (move === 'next') {
        const starts = indexes.map((index) => whole(cursor.starts[index]) + whole(cursor.counts[index]));
        return { keep: 'newest', starts, counts: indexes.map(() => size) };
    }
    const ends = indexes.map((index) => (
        move === 'last' ? whole(cursor.totals[index]) : whole(cursor.starts[index])
    ));
    const starts = ends.map((end) => Math.max(0, end - size));
    return { keep: 'oldest', starts, counts: ends.map((end, index) => end - starts[index]) };
}

// Choose the page: merge the windows in list order and keep `take` rows from
// the kept end, then give each chain that many rows from its own window edge,
// so a chain whose order disagrees with the merge order never skips a row.
export function selectPage(windows, take, keep, merge, { keepPicked = false } = {}) {
    const merged = merge(windows);
    const picked = keep === 'oldest'
        ? merged.slice(Math.max(0, merged.length - take))
        : merged.slice(0, take);
    const counts = windows.map(({ coin }) => picked.filter((row) => row.coin === coin).length);
    if (keepPicked) return { counts, rows: picked };
    const runs = windows.map(({ coin, rows }, index) => ({
        coin,
        rows: keep === 'oldest'
            ? rows.slice(rows.length - counts[index])
            : rows.slice(0, counts[index]),
    }));
    return { counts, rows: merge(runs) };
}

// The row keys a keyset list keeps per chain: the positions just above, at the
// top of, at the bottom of and just below the chain's run on the page.
export function edgeKeys(known, start, count) {
    const edges = [start - 1, start, start + count - 1, start + count];
    return Object.fromEntries(edges.filter((position) => (
        position >= 0 && known[position] !== undefined
    )).map((position) => [position, known[position]]));
}

export function keyReader(keys) {
    return keys ? (position) => keys[position] : undefined;
}

// Rows kept from the bottom on the last page so that it starts on the same
// boundary as counting whole pages down from the top.
export function lastPageRows(totals, size) {
    const total = sum(totals);
    return total === 0 ? 0 : total - (chainPageCount(totals, size) - 1) * size;
}

// Whether each chain can serve its window for the next or previous step: from
// an end, or by a key the cursor holds when the list pages by keyset.
export function cursorReach(cursor) {
    const { counts, keys, page, size, starts, totals } = cursor;
    const keyAt = (index) => keyReader(keys?.[index]);
    const hasNext = page < chainPageCount(totals, size) && starts.every((start, index) => (
        chainWindowReachable(start + counts[index], size, totals[index], keyAt(index))
    ));
    const hasPrev = page > 1 && starts.every((start, index) => {
        const from = Math.max(0, start - size);
        return chainWindowReachable(from, start - from, totals[index], keyAt(index));
    });
    return { hasNext, hasPrev };
}

// The cursor as a short URL value: per chain start.count.total and, for a keyset
// list, its top row key. Integers use base 36 and composite JSON uses a tagged,
// percent-encoded value; chains are joined by '_'.
export function cursorToUrl(cursor) {
    if (!cursor || cursor.page <= 1) return null;
    return cursor.starts.map((start, index) => {
        const parts = [start, cursor.counts[index], cursor.totals[index]];
        const top = cursor.keys?.[index]?.[start];
        if (Number.isSafeInteger(top) && top >= 0) parts.push(top.toString(36));
        else if (typeof top === 'string') {
            const encoded = encodeURIComponent(top).replaceAll('.', '%2E').replaceAll('_', '%5F');
            parts.push(`j${encoded}`);
        }
        return parts.map((value, part) => part < 3 ? whole(value).toString(36) : value).join('.');
    }).join('_');
}

export function cursorFromUrl(text, { page, key, size, chainCount }) {
    if (typeof text !== 'string' || page <= 1) return null;
    let chains;
    try {
        chains = text.split('_').map((chain) => chain.split('.').map((part, index) => (
            index < 3 || !part.startsWith('j') ? parseInt(part, 36) : decodeURIComponent(part.slice(1))
        )));
    } catch {
        return null;
    }
    const valid = chains.length === chainCount && chains.every((parts) => (
        (parts.length === 3 || parts.length === 4)
        && parts.slice(0, 3).every(Number.isSafeInteger)
        && (parts.length === 3 || typeof parts[3] === 'string' || Number.isSafeInteger(parts[3]))
    ));
    if (!valid) return null;
    return {
        counts: chains.map((parts) => parts[1]),
        key,
        keys: chains.map(([start, , , top]) => (top === undefined ? {} : { [start]: top })),
        page,
        size,
        starts: chains.map((parts) => parts[0]),
        totals: chains.map((parts) => parts[2]),
    };
}
