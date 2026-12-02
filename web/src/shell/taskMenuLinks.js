// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Code } from 'lucide-react';

import { DATA_MENU } from './dataMenu.js';

function missing(menuKey, label) {
    throw new Error(`Task menu "${menuKey}" cannot resolve "${label}"`);
}

function freezeItems(items) {
    return Object.freeze(items.map((item) => Object.freeze(item)));
}

function resolveGroup(name, menuKey, links, menu) {
    if (name === menu.history.label) {
        return Object.freeze({
            label: menu.history.label,
            icon: menu.history.icon,
            single: true,
            items: freezeItems([{
                label: menu.history.label,
                href: links.history.href,
                icon: menu.history.icon,
            }]),
        });
    }

    if (name === 'API') {
        return Object.freeze({
            label: 'API',
            icon: Code,
            single: true,
            items: freezeItems([{ label: 'API', href: links.api.href, icon: Code }]),
        });
    }

    const dataGroup = menu.groups.find((group) => group.label === name);
    if (!dataGroup) {
        return missing(menuKey, name);
    }

    const linkGroup = links.groups.find((group) => group.label === name);
    if (!linkGroup) {
        return missing(menuKey, name);
    }

    const items = dataGroup.items.map((item) => {
        const link = linkGroup.items.find((candidate) => candidate.label === item.label);
        if (!link) {
            return missing(menuKey, item.label);
        }
        return { label: item.label, href: link.href, icon: item.icon };
    });

    return Object.freeze({
        label: dataGroup.label,
        icon: dataGroup.icon,
        single: false,
        items: freezeItems(items),
    });
}

function resolveTaskMenu(taskMenu, links, menu) {
    const columns = Object.freeze(taskMenu.columns.map((column) => Object.freeze(
        column.map((name) => resolveGroup(name, taskMenu.key, links, menu)),
    )));
    const resolvedGroups = new Map(columns.flat().map((group) => [group.label, group]));
    const featured = Object.freeze(taskMenu.featured.map((entry) => {
        const group = resolvedGroups.get(entry.group);
        if (!group) {
            return missing(taskMenu.key, entry.group);
        }
        const item = group.items.find((candidate) => candidate.label === entry.item);
        if (!item) {
            return missing(taskMenu.key, entry.item);
        }
        return Object.freeze({
            label: item.label,
            note: entry.note,
            icon: item.icon,
            href: item.href,
            group: group.label,
        });
    }));

    return Object.freeze({
        key: taskMenu.key,
        label: taskMenu.label,
        icon: taskMenu.icon,
        note: taskMenu.note,
        featured,
        columns,
        pageCount: columns.flat().reduce((count, group) => count + group.items.length, 0),
    });
}

export function taskMenuLinks(menus, links, menu = DATA_MENU) {
    return Object.freeze(menus.map((taskMenu) => resolveTaskMenu(taskMenu, links, menu)));
}
