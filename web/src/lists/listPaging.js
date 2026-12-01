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

export const LIST_PAGE_SIZE = 25;
export const LIST_ROW_CEILING = 100000;

export function maxListPage(size = LIST_PAGE_SIZE) {
    return Math.floor((LIST_ROW_CEILING - 1) / size) + 1;
}

function wholePage(value) {
    const number = Number(value);

    return Number.isFinite(number) && Number.isInteger(number) && number >= 1 ? number : 1;
}

export function listQuery(page) {
    const normalized = Math.min(wholePage(page), maxListPage());

    return normalized === 1
        ? { limit: LIST_PAGE_SIZE }
        : { limit: LIST_PAGE_SIZE, page: normalized };
}

export function pageCount(total, size = LIST_PAGE_SIZE) {
    const number = Number(total);

    if (!Number.isFinite(number) || number < 1) {
        return 0;
    }

    return Math.min(Math.ceil(number / size), maxListPage(size));
}

export function pagerState(total, page) {
    const pages = pageCount(total);
    const normalized = Math.min(wholePage(page), Math.max(pages, 1));

    return {
        page: normalized,
        pages,
        hasPrev: normalized > 1,
        hasNext: normalized < pages,
    };
}
