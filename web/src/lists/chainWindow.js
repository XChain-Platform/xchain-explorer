// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

// Read any run of one chain's list positions, from whichever end serves it.
// The API pages `limit` (at most 100) positions at offset (page-1)*limit while
// that offset is at most 100,000; deeper windows come from the bottom or a key.

export const POSITION_CAP = 100000;
export const API_LIMIT_MAX = 100;

function whole(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, Math.trunc(number)) : 0;
}

function knownTotal(total) {
    if (total === null || total === undefined || total === '') return null;
    const number = Number(total);
    return Number.isFinite(number) && number >= 0 ? Math.trunc(number) : null;
}

function rowKey(value) {
    const number = Number(value);
    if (Number.isSafeInteger(number) && number >= 0) return number;
    if (typeof value !== 'string') return null;
    try {
        const parts = JSON.parse(value);
        return Array.isArray(parts) && parts.length > 1 ? value : null;
    } catch {
        return null;
    }
}

function adjacentKey(value, step) {
    if (typeof value === 'number') return value + step;
    try {
        const parts = JSON.parse(value);
        const last = parts.length - 1;
        if (Number.isSafeInteger(Number(parts[last]))) parts[last] = Number(parts[last]) + step;
        else if (typeof parts[last] === 'string' && step > 0) parts[last] += '\uffff';
        else return null;
        return JSON.stringify(parts);
    } catch {
        return null;
    }
}

function pagePlan(offset, count, limit) {
    const first = Math.floor(offset / limit);
    const last = Math.floor((offset + count - 1) / limit);
    // Every page read must start at or above the deepest offset the API serves.
    if (last * limit > POSITION_CAP) return null;
    const pages = first === last ? [first + 1] : [first + 1, last + 1];
    return { limit, pages, sliceStart: offset - first * limit };
}

// Choose the API pages covering `count` positions at `offset`: the page size
// first (an aligned page sends today's exact query), then any limit up to 100
// that holds the window in one page, else two pages at the page size.
export function windowPages(offset, count, size = count) {
    const start = whole(offset);
    const wanted = Math.min(API_LIMIT_MAX, whole(count));
    if (wanted === 0) return { limit: 0, pages: [], sliceStart: 0 };
    const preferred = Math.min(API_LIMIT_MAX, Math.max(wanted, whole(size)));

    const aligned = pagePlan(start, wanted, preferred);
    if (aligned && aligned.pages.length === 1) return aligned;
    for (let limit = wanted; limit <= API_LIMIT_MAX; limit += 1) {
        const single = pagePlan(start, wanted, limit);
        if (single && single.pages.length === 1) return single;
    }
    return aligned;
}

// Bound a window by a neighbouring row's scalar or composite key. `before` the
// row above it or `after` the row below it is exact; scalar edge keys can also
// serve with their bound moved by one.
function keysetBound(begin, wanted, keyAt) {
    if (typeof keyAt !== 'function') return null;
    const above = begin > 0 ? rowKey(keyAt(begin - 1)) : null;
    if (above !== null) return { before: above };
    const first = rowKey(keyAt(begin));
    const aboveFirst = adjacentKey(first, 1);
    if (aboveFirst !== null) return { before: aboveFirst };
    const below = rowKey(keyAt(begin + wanted));
    if (below !== null) return { after: below };
    const last = rowKey(keyAt(begin + wanted - 1));
    const belowLast = adjacentKey(last, -1);
    return belowLast !== null ? { after: belowLast } : null;
}

// Plan which end of the list, or which key bound, serves the window; null when
// none can. `keyAt(position)` gives known row keys of a list with keyset paging.
export function chainWindowPlan(start, count, total, keyAt) {
    const begin = whole(start);
    const size = Math.min(API_LIMIT_MAX, whole(count));
    const rows = knownTotal(total);
    const wanted = rows === null ? size : Math.min(size, Math.max(0, rows - begin));
    if (wanted === 0) return { order: 'desc', wanted: 0, limit: 0, pages: [], sliceStart: 0 };

    const top = windowPages(begin, wanted, size);
    if (top) return { order: 'desc', wanted, ...top };
    const bottom = rows === null ? null : windowPages(rows - begin - wanted, wanted, size);
    if (bottom) return { order: 'asc', wanted, ...bottom };
    const bound = keysetBound(begin, wanted, keyAt);
    return bound ? { order: 'keyset', wanted, limit: wanted, pages: [1], sliceStart: 0, bound } : null;
}

export function chainWindowReachable(start, count, total, keyAt) {
    return chainWindowPlan(start, count, total, keyAt) !== null;
}

function pageQuery(query, plan, page) {
    if (plan.order === 'keyset') return { ...query, limit: plan.limit, ...plan.bound };
    const paging = page === 1 ? { limit: plan.limit } : { limit: plan.limit, page };
    return plan.order === 'asc' ? { ...query, ...paging, sortorder: 'asc' } : { ...query, ...paging };
}

function bodyRows(body) {
    if (Array.isArray(body)) return body;
    return Array.isArray(body?.data) ? body.data : [];
}

// One unit per list position. Where a position holds several rows (a send's
// legs share its action_index) its rows stay together in the API's own order,
// and mapRows shapes each position's rows; otherwise mapRows sees the page.
function positionsOf(raw, positionKey, mapRows) {
    if (!positionKey) {
        const mapped = typeof mapRows === 'function' ? mapRows(raw) : raw;
        return mapped.map((row) => [row]);
    }
    const units = [];
    raw.forEach((row) => {
        const current = units[units.length - 1];
        if (current && current[0][positionKey] === row[positionKey]) current.push(row);
        else units.push([row]);
    });
    return typeof mapRows === 'function' ? units.map((unit) => mapRows(unit)) : units;
}

// Return the `count` positions at 0-based `start` of one chain's list, newest
// first, as `units` (each position's rows) and `rows` (all of them, flattened).
// At most two reads, plus one for the total when a reload opens deep in a list.
export async function readChainWindow({
    read,
    endpoint,
    coin,
    params = {},
    query = {},
    start,
    count,
    total,
    mapRows,
    positionKey,
    keyAt,
}) {
    const requestParams = coin === undefined ? params : { ...params, COIN: coin };
    let known = knownTotal(total);
    let plan = chainWindowPlan(start, count, known, keyAt);
    let probes = 0;
    if (plan === null && known === null) {
        const head = await read(endpoint, requestParams, {
            query: { ...query, limit: Math.max(1, Math.min(API_LIMIT_MAX, whole(count))) },
        });
        probes = 1;
        known = knownTotal(Array.isArray(head) ? undefined : head?.total);
        plan = known === null ? null : chainWindowPlan(start, count, known, keyAt);
    }
    const empty = { body: null, reads: probes, rows: [], units: [], total: known };
    if (plan === null) return { ...empty, unreachable: true };
    if (plan.wanted === 0) return empty;

    const bodies = await Promise.all(plan.pages.map((page) => (
        read(endpoint, requestParams, { query: pageQuery(query, plan, page) })
    )));
    const units = positionsOf(bodies.flatMap(bodyRows), positionKey, mapRows);
    const window = units.slice(plan.sliceStart, plan.sliceStart + plan.wanted);
    const shown = plan.order === 'asc' ? window.reverse() : window;
    const body = bodies[bodies.length - 1];
    const answered = knownTotal(Array.isArray(body) ? undefined : body?.total);
    return {
        body,
        reads: probes + bodies.length,
        rows: shown.flat(),
        units: shown,
        total: answered ?? known,
        // The one page body read, untouched, when it is exactly the window.
        whole: plan.order === 'desc' && bodies.length === 1 && typeof mapRows !== 'function'
            && window.length === units.length,
    };
}
