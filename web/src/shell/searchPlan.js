// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { DATA_MENU } from './dataMenu.js';
import { navIcon } from './navIcons.js';
import { TASK_MENUS } from './taskMenus.js';

export const SEARCH_TYPES = Object.freeze({
    addresses: 'address',
    broadcasts: 'broadcast',
    contracts: 'contract',
    tokens: 'token',
    transactions: 'transaction',
});

const PAGE_SEARCH_LIMIT = 6;
const PAGE_GROUPS = new Map(TASK_MENUS.flatMap((menu) => (
    menu.columns.flat().map((group) => [group, menu.label])
)));
export const SEARCH_PAGES = Object.freeze([
    {
        ...DATA_MENU.history,
        group: DATA_MENU.history.label,
        menu: PAGE_GROUPS.get(DATA_MENU.history.label),
    },
    {
        label: 'API',
        path: 'api',
        icon: navIcon('API'),
        group: 'API',
        menu: PAGE_GROUPS.get('API'),
        root: true,
    },
    ...DATA_MENU.groups.flatMap((group) => group.items.map((item) => ({
        ...item,
        group: group.label,
        menu: PAGE_GROUPS.get(group.label),
    }))),
]);

export function matchingPages(query) {
    const needle = String(query ?? '').trim().toLowerCase();
    if (needle.length < 2) return [];

    return SEARCH_PAGES
        .filter(({ label }) => label.toLowerCase().includes(needle))
        .slice(0, PAGE_SEARCH_LIMIT);
}

export function typedSearchReads(results) {
    const reads = [];

    for (const result of results) {
        if (!result.ok || !result.data?.totals) continue;

        for (const [key, type] of Object.entries(SEARCH_TYPES)) {
            const total = Number(result.data.totals[key]);
            if (Number.isFinite(total) && total > 0) {
                reads.push({ coin: result.coin, type });
            }
        }
    }

    return reads;
}

export function searchMatches(reads) {
    const matches = [];

    for (const read of reads) {
        if (!read.ok || !Array.isArray(read.data?.data)) continue;

        for (const row of read.data.data) {
            matches.push({ coin: read.coin, type: read.type, row });
        }
    }

    return matches;
}

export function bestMatchTokens(matches, query) {
    const needle = String(query ?? '').toLocaleLowerCase();
    const exact = matches.filter(({ row, type }) => (
        type === 'token' && String(row.tick).toLocaleLowerCase() === needle
    ));
    return [...new Map(exact.map((match) => [match.coin, match])).values()];
}

export function singleMatch(matches) {
    return matches.length === 1 ? matches[0] : null;
}
