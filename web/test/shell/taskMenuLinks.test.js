// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Blocks, Code } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { DATA_MENU } from '../../src/shell/dataMenu.js';
import { menuLinks } from '../../src/shell/menuLinks.js';
import { taskMenuLinks } from '../../src/shell/taskMenuLinks.js';
import { listConfig } from '../../src/templates/listRegistry.js';

const TASK_MENUS = [
    {
        key: 'blockchain',
        label: 'Blockchain',
        icon: Blocks,
        note: 'Blocks, actions, tokens and transfers',
        featured: [
            { group: 'Token Lifecycle', item: 'Tokens', note: 'Every token issued' },
            { group: 'Utility', item: 'Actions', note: 'Every action recorded' },
            { group: 'Utility', item: 'Blocks', note: 'Every indexed block' },
            { group: 'Utility', item: 'Addresses', note: 'Every address seen' },
        ],
        columns: [
            ['History', 'Utility'],
            ['Token Lifecycle', 'Transfers'],
        ],
    },
    {
        key: 'developers',
        label: 'Developers',
        icon: Code,
        note: 'Contracts, oracles, data and the API',
        featured: [
            { group: 'API', item: 'API', note: 'The Explorer API' },
            { group: 'Smart Contracts', item: 'Contracts', note: 'Every deployed contract' },
            { group: 'Smart Contracts', item: 'Executions', note: 'Every contract execution' },
            { group: 'Oracles', item: 'Prices', note: 'Token prices' },
        ],
        columns: [
            ['Smart Contracts', 'Data & Communications'],
            ['Oracles', 'API'],
        ],
    },
];

const LEGACY_BASE = 'https://explorer.xchain.io';

function linksFor(network) {
    return menuLinks({ legacyBase: LEGACY_BASE, network });
}

function listHref(network, coin, path) {
    const root = listConfig(path)?.multiChain === true ? network : coin;
    return `/${root}/${path}`;
}

function dataGroup(label) {
    return DATA_MENU.groups.find((group) => group.label === label);
}

function expectedPageCount(taskMenu) {
    return taskMenu.columns.flat().reduce((count, name) => {
        if (name === DATA_MENU.history.label || name === 'API') {
            return count + 1;
        }
        return count + dataGroup(name).items.length;
    }, 0);
}

describe('taskMenuLinks', () => {
    it('resolves featured pages, special pages and dynamic page counts', () => {
        const links = linksFor('testnet');
        const before = TASK_MENUS.map(({ featured, columns }) => JSON.stringify({
            featured,
            columns,
        }));
        const result = taskMenuLinks(TASK_MENUS, links);
        const blockchain = result.find(({ key }) => key === 'blockchain');
        const developers = result.find(({ key }) => key === 'developers');
        const expectedFeatured = TASK_MENUS[0].featured.map((entry) => {
            const group = dataGroup(entry.group);
            const item = group.items.find(({ label }) => label === entry.item);
            const linkGroup = links.groups.find(({ label }) => label === entry.group);
            const link = linkGroup.items.find(({ label }) => label === entry.item);
            return {
                label: entry.item,
                note: entry.note,
                icon: item.icon,
                href: link.href,
                group: entry.group,
            };
        });

        expect(blockchain.featured).toEqual(expectedFeatured);
        expect(blockchain.columns[0][0]).toEqual({
            label: 'History',
            icon: DATA_MENU.history.icon,
            single: true,
            items: [{
                label: 'History',
                href: links.history.href,
                icon: DATA_MENU.history.icon,
            }],
        });

        const apiFeatured = developers.featured.find(({ label }) => label === 'API');
        const apiColumn = developers.columns.flat().find(({ label }) => label === 'API');
        expect(apiFeatured).toMatchObject({ href: links.api.href, icon: Code, group: 'API' });
        expect(apiColumn).toEqual({
            label: 'API',
            icon: Code,
            single: true,
            items: [{ label: 'API', href: links.api.href, icon: Code }],
        });
        result.forEach((taskMenu, index) => {
            expect(taskMenu.pageCount).toBe(expectedPageCount(TASK_MENUS[index]));
        });
        expect(TASK_MENUS.map(({ featured, columns }) => JSON.stringify({
            featured,
            columns,
        }))).toEqual(before);
    });

    it('uses every mainnet group href supplied by menuLinks', () => {
        const result = taskMenuLinks(TASK_MENUS, linksFor('mainnet'));
        const groupItems = result.flatMap(({ columns }) => columns.flat())
            .filter(({ single }) => !single)
            .flatMap(({ items }) => items);

        expect(groupItems.length).toBeGreaterThan(0);
        groupItems.forEach(({ href }) => {
            const path = href.split('/').at(-1);
            expect(href).toBe(path === 'mempool' ? '/mainnet/mempool' : listHref('mainnet', 'BTC', path));
        });
    });

    it('rejects unknown column and featured labels with the menu key', () => {
        const links = linksFor('testnet');
        const unknownColumn = [{
            ...TASK_MENUS[0],
            columns: [['Missing group']],
            featured: [],
        }];
        const unknownFeatured = [{
            ...TASK_MENUS[0],
            featured: [{ group: 'Utility', item: 'Missing page', note: 'Missing' }],
        }];

        expect(() => taskMenuLinks(unknownColumn, links)).toThrow(/blockchain.*Missing group/);
        expect(() => taskMenuLinks(unknownFeatured, links)).toThrow(/blockchain.*Missing page/);
    });

    it('freezes the result and every task menu entry', () => {
        const result = taskMenuLinks(TASK_MENUS, linksFor('testnet'));

        expect(Object.isFrozen(result)).toBe(true);
        expect(result.every(Object.isFrozen)).toBe(true);
    });
});
