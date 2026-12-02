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

export const LIST_PAGE_SIZE = 25;
export const LIST_PAGE_SIZES = Object.freeze([25, 50, 100]);
export const LIST_ROW_CEILING = 100000;

export function listPageSize(value) {
    if (typeof value !== 'number' && typeof value !== 'string') {
        return LIST_PAGE_SIZE;
    }

    const number = Number(value);

    return LIST_PAGE_SIZES.includes(number) ? number : LIST_PAGE_SIZE;
}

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

    return Math.min(Math.ceil(number / size), maxListPage(size));
}

export function pagerState(total, page, size = getPreference('rows')) {
    const normalizedSize = listPageSize(size);
    const pages = pageCount(total, normalizedSize);
    const normalized = Math.min(wholePage(page), Math.max(pages, 1));

    return {
        page: normalized,
        pages,
        hasPrev: normalized > 1,
        hasNext: normalized < pages,
    };
}
