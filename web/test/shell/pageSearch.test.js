// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';

import { DATA_MENU_ITEM_COUNT } from '../../src/shell/dataMenu.js';
import { matchPages, menuPages } from '../../src/shell/pageSearch.js';

describe('page search', () => {
    it('flattens the data menu in order with group details', () => {
        const pages = menuPages();

        expect(pages).toHaveLength(DATA_MENU_ITEM_COUNT);
        expect(pages[0]).toMatchObject({
            label: 'History',
            path: 'history',
            group: null,
            groupIcon: null,
        });
        expect(pages[0].icon).toBeTruthy();
        expect(pages.find(({ label }) => label === 'Order Matches')).toMatchObject({
            group: 'Orders',
        });
        expect(pages.find(({ label }) => label === 'Order Matches').groupIcon).toBeTruthy();
    });

    it('skips later pages with a path that was already listed', () => {
        const menu = {
            history: { label: 'History', path: 'shared', icon: 'history-icon' },
            groups: [{
                label: 'Group',
                icon: 'group-icon',
                items: [
                    { label: 'Duplicate', path: 'shared', icon: 'duplicate-icon' },
                    { label: 'Unique', path: 'unique', icon: 'unique-icon' },
                ],
            }],
        };

        expect(menuPages(menu)).toEqual([
            {
                label: 'History',
                path: 'shared',
                icon: 'history-icon',
                group: null,
                groupIcon: null,
            },
            {
                label: 'Unique',
                path: 'unique',
                icon: 'unique-icon',
                group: 'Group',
                groupIcon: 'group-icon',
            },
        ]);
    });

    it('puts matching label prefixes first and keeps menu order', () => {
        expect(matchPages('disp').map(({ label }) => label)).toEqual([
            'Dispensers',
            'Dispenses',
            'Dispenser Expirations',
            'Dispenser Closes',
            'Dispenser Cancellations',
            'Dispenser Edits',
        ]);
        expect(matchPages('STAKES').map(({ label }) => label)).toEqual([
            'Stakes',
            'Unstakes',
            'Contract Stakes',
            'Contract Unstakes',
        ]);
    });

    it('keeps pages with duplicate labels and distinct paths', () => {
        expect(matchPages('markets').map(({ path }) => path)).toEqual([
            'markets',
            'bet_feeds',
        ]);
    });

    it.each(['d', '', null, 'a'.repeat(64)])('rejects non-page query %j', (query) => {
        expect(matchPages(query)).toEqual([]);
    });

    it('trims queries and limits results', () => {
        expect(matchPages('  di  ')).toEqual(matchPages('di'));
        expect(matchPages('de')).toHaveLength(6);
    });

    it('searches a caller-supplied page list', () => {
        const pages = [{ label: 'API', path: 'api' }];

        expect(matchPages('ap', pages)).toEqual(pages);
    });
});
