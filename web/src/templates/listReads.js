// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readChainWindow } from '../lists/chainWindow.js';
import { keysetCursor, keysetKey, positionKey } from '../lists/keysetLists.js';
import { listPageSize, pageCount } from '../lists/listPaging.js';
import { loadMultiChainPage } from '../lists/multiChain.js';

// The shown page's row keys by position, which bound a keyset step next to it.
export function pageAnchor(endpoint, start, units) {
    const field = keysetKey(endpoint);
    if (!field) return undefined;
    return { start, keys: units.map((unit) => keysetCursor(endpoint, unit[0])) };
}

export function anchorReader(anchor) {
    if (!anchor || !Array.isArray(anchor.keys)) return undefined;
    return (position) => anchor.keys[position - anchor.start];
}

// Where to go when a read named a page it could not show (a typed, bookmarked or
// stale URL): page 1 for a middle with no key, the last page for one past the end.
export function redirectedPage(response, { multiChain, page, rowsPerPage, total }) {
    if (response?.unreachable) return { page: 1, shown: { total, size: rowsPerPage, page: null } };
    const empty = multiChain ? response?.rows?.length === 0 : response?.pastEnd === true;
    if (!empty || page <= 1) return null;
    if (!(total > 0)) return { page: 1, shown: null };
    if (multiChain) {
        // A cursor on no page moves to the true last page from its totals.
        return { page: response.pages, shown: { cursor: { ...response.cursor, page: 0 }, size: rowsPerPage, page: null } };
    }
    return { page: pageCount(total, rowsPerPage), shown: { total, size: rowsPerPage, page: null } };
}

// Read one page of a registry list. A single-chain page P is the window of list
// positions (P-1)*size onward; past the top 100,000 it needs the shown `total`,
// and in the middle of a keyset list the shown page's `anchor` keys.
export async function readListPage({
    client,
    coin,
    coins,
    pageConfig,
    page,
    rowsPerPage,
    read = client.read,
    total,
    cursor,
    anchor,
}) {
    if (pageConfig.multiChain === true && !coin) {
        return loadMultiChainPage(
            client,
            coins,
            pageConfig.endpoint,
            page,
            rowsPerPage,
            pageConfig.multiChainSort,
            pageConfig.mapRows,
            read,
            cursor,
        );
    }
    const size = listPageSize(rowsPerPage);
    const number = Number(page);
    const start = ((Number.isInteger(number) && number >= 1 ? number : 1) - 1) * size;
    const window = await readChainWindow({
        read,
        endpoint: pageConfig.endpoint,
        coin,
        start,
        count: size,
        total: start === 0 ? undefined : total,
        mapRows: pageConfig.mapRows,
        positionKey: positionKey(pageConfig.endpoint),
        keyAt: anchorReader(anchor),
    });
    if (window.unreachable) return { data: [], total: window.total, unreachable: true };
    if (start > 0 && window.rows.length === 0) return { data: [], total: window.total, pastEnd: true };
    const meta = window.body && !Array.isArray(window.body) ? window.body : {};
    return {
        ...meta,
        data: window.rows,
        total: window.total ?? meta.total,
        anchor: pageAnchor(pageConfig.endpoint, start, window.units),
    };
}
