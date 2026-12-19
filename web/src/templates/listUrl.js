// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { listPageSize } from '../lists/listPaging.js';
import { cursorFromUrl, cursorKey, cursorToUrl } from '../lists/multiChainCursor.js';
import { pageParams, readUrlParam, urlPage, writeUrlParams } from '../shell/urlState.js';

// The page size a list's URL state counts in.
export function urlSize(multiChain, rowsPerPage) {
    return multiChain ? Math.max(1, Math.trunc(Number(rowsPerPage)) || 1) : listPageSize(rowsPerPage);
}

function keyParam(browser) {
    const text = readUrlParam('at', browser);
    const key = text === null ? NaN : Number(text);
    if (Number.isSafeInteger(key) && key >= 0) return key;
    if (typeof text !== 'string') return null;
    try {
        return Array.isArray(JSON.parse(text)) ? text : null;
    } catch {
        return null;
    }
}

// The list page the URL names, with what reading it needs: the all-chains
// cursor it was reached by, or the key of its top row on a keyset list.
export function listFromUrl({ multiChain, endpoint, coins, sortField, rowsPerPage, browser = window }) {
    const size = urlSize(multiChain, rowsPerPage);
    const page = urlPage(browser, size);
    if (page === 1) return { page: 1, shown: null };
    if (multiChain) {
        const cursor = cursorFromUrl(readUrlParam('cursor', browser), {
            page,
            key: cursorKey(endpoint, coins, sortField),
            size,
            chainCount: coins.length,
        });
        return cursor ? { page, shown: { cursor, size: rowsPerPage, page: null } } : { page: 1, shown: null };
    }
    const key = keyParam(browser);
    const anchor = key === null ? undefined : { start: (page - 1) * size, keys: [key] };
    return { page, shown: { anchor, size: rowsPerPage, page: null } };
}

// Record the page just shown in the URL: a page turn adds one history entry,
// while opening, reloading or going Back only corrects the current one.
export function writeListUrl({ page, cursor, anchor, size }, push, browser = window) {
    const deep = page > 1;
    writeUrlParams({
        ...pageParams(page, size),
        cursor: deep ? cursorToUrl(cursor) : null,
        at: deep && !cursor ? anchor?.keys?.[0] : null,
    }, { push }, browser);
}

export function clearListUrl(browser = window) {
    writeUrlParams({ ...pageParams(1), cursor: null, at: null }, {}, browser);
}
