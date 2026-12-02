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

export function menuPages(menu = DATA_MENU) {
    const pages = [];
    const paths = new Set();

    const addPage = (page, group = null) => {
        if (paths.has(page.path)) return;

        paths.add(page.path);
        pages.push({
            label: page.label,
            path: page.path,
            icon: page.icon,
            group: group?.label ?? null,
            groupIcon: group?.icon ?? null,
        });
    };

    addPage(menu.history);
    menu.groups.forEach((group) => {
        group.items.forEach((page) => addPage(page, group));
    });

    return pages;
}

export function matchPages(text, pages = menuPages(), limit = 6) {
    if (typeof text !== 'string') return [];

    const query = text.trim().toLowerCase();
    if (query.length < 2) return [];

    const starts = [];
    const contains = [];

    pages.forEach((page) => {
        const label = page.label.toLowerCase();
        if (label.startsWith(query)) starts.push(page);
        else if (label.includes(query)) contains.push(page);
    });

    return starts.concat(contains).slice(0, limit);
}
