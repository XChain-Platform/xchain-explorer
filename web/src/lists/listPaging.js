/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *********************************************************************/

import { getPreference } from '../shell/preferences.js';
import { chainWindowReachable } from './chainWindow.js';

export const LIST_PAGE_SIZE = 10;
export const LIST_PAGE_SIZES = Object.freeze([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
export const LIST_ROW_CEILING = 100000;

export function listPageSize(value) {
    if (typeof value !== 'number' && typeof value !== 'string') {
        return LIST_PAGE_SIZE;
    }

    let number;
    try {
        number = Number(value);
    } catch {
        return LIST_PAGE_SIZE;
    }
    if (!Number.isFinite(number)) return LIST_PAGE_SIZE;

    return Math.min(100, Math.max(10, Math.round(number / 10) * 10));
}

// The deepest page a plain top-down query can name; deeper pages are read from
// the other end of the list (see chainWindow.js), so this no longer caps a list.
export function maxListPage(size = LIST_PAGE_SIZE) {
    return Math.floor((LIST_ROW_CEILING - 1) / size) + 1;
}

function wholePage(value) {
    const number = Number(value);

    return Number.isFinite(number) && Number.isInteger(number) && number >= 1 ? number : 1;
}

export function listQuery(page, size = getPreference('rows')) {
    const normalizedSize = listPageSize(size);
    const normalized = Math.min(wholePage(page), maxListPage(normalizedSize));

    return normalized === 1
        ? { limit: normalizedSize }
        : { limit: normalizedSize, page: normalized };
}

export function pageCount(total, size = getPreference('rows')) {
    const number = Number(total);

    if (!Number.isFinite(number) || number < 1) {
        return 0;
    }

    return Math.ceil(number / listPageSize(size));
}

// A page is reachable from either end within the deepest offset served. Past
// that (the middle of a list over about 200,000 rows) only a keyset list can
// step there, bounded by the shown page next to it.
export function pageReachable(page, total, size = getPreference('rows'), keyset = false) {
    const normalizedSize = listPageSize(size);
    return keyset
        || chainWindowReachable((wholePage(page) - 1) * normalizedSize, normalizedSize, total);
}

// The page to read for a request: a keyset step into the middle can only move
// one page from the shown page, so a second click lands one page further.
export function pageStep(page, shownPage, total, size = getPreference('rows'), keyset = false) {
    const wanted = wholePage(page);
    if (!keyset || !shownPage || Math.abs(wanted - shownPage) <= 1) return wanted;
    if (pageReachable(wanted, total, size)) return wanted;
    return shownPage + Math.sign(wanted - shownPage);
}

export function pagerState(total, page, size = getPreference('rows'), keyset = false) {
    const normalizedSize = listPageSize(size);
    const pages = pageCount(total, normalizedSize);
    const normalized = Math.min(wholePage(page), Math.max(pages, 1));

    return {
        page: normalized,
        pages,
        hasPrev: normalized > 1 && pageReachable(normalized - 1, total, normalizedSize, keyset),
        hasNext: normalized < pages && pageReachable(normalized + 1, total, normalizedSize, keyset),
        hasFirst: normalized > 1,
        hasLast: normalized < pages,
    };
}
