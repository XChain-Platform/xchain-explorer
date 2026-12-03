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

import { describe, expect, it } from 'vitest';

import { TOKEN_TAB_GROUPS, TOKEN_TABS } from '../../src/pages/token/tokenTabs.js';

const EXPECTED_VISIBLE = [
    { key: 'overview', label: 'Overview' },
    { key: 'details', label: 'Details' },
    { key: 'history', label: 'History' },
    { key: 'holders', label: 'Holders' },
    { key: 'mints', label: 'Mints' },
    { key: 'sends', label: 'Sends' },
    { key: 'issues', label: 'Issues' },
];

const EXPECTED_MORE = [
    { key: 'fees', label: 'Fees' },
    { key: 'orders', label: 'Orders' },
    { key: 'bridge-transfers', label: 'Bridge transfers' },
    { key: 'markets', label: 'Markets' },
    { key: 'airdrops', label: 'Airdrops' },
    { key: 'callbacks', label: 'Callbacks' },
    { key: 'destroys', label: 'Destroys' },
    { key: 'dispensers', label: 'Dispensers' },
    { key: 'dispenses', label: 'Dispenses' },
    { key: 'dividends', label: 'Dividends' },
    { key: 'files', label: 'Files' },
    { key: 'order_matches', label: 'Order matches' },
    { key: 'swaps', label: 'Swaps' },
    { key: 'swap_matches', label: 'Swap matches' },
    { key: 'sleeps', label: 'Sleeps' },
    { key: 'links', label: 'Links' },
    { key: 'prices', label: 'Prices' },
    { key: 'subtokens', label: 'Subtokens' },
];

const TOKEN_LIST_KEYS = [
    'history',
    'holders',
    'mints',
    'sends',
    'issues',
    'fees',
    'orders',
    'bridge-transfers',
    'markets',
    'airdrops',
    'callbacks',
    'destroys',
    'dispensers',
    'dispenses',
    'dividends',
    'files',
    'order_matches',
    'swaps',
    'swap_matches',
    'sleeps',
    'links',
    'prices',
    'subtokens',
];

const TOKEN_TAB_GROUP_NAMES = new Set(TOKEN_TAB_GROUPS.map(({ group }) => group));

function keyAndLabel({ key, label }) {
    return { key, label };
}

describe('TOKEN_TABS', () => {
    it('keeps the ruled visible and More tab order and labels', () => {
        expect(TOKEN_TABS.visible.map(keyAndLabel)).toEqual(EXPECTED_VISIBLE);
        expect(TOKEN_TABS.more.map(keyAndLabel)).toEqual(EXPECTED_MORE);
        expect(TOKEN_TABS.visible).toHaveLength(7);
        expect(TOKEN_TABS.more).toHaveLength(18);
        expect(TOKEN_TABS.visible[0].key).toBe('overview');
    });

    it('assigns every tab to a declared group', () => {
        const tabs = [...TOKEN_TABS.visible, ...TOKEN_TABS.more];

        expect(tabs.every(({ group }) => TOKEN_TAB_GROUP_NAMES.has(group))).toBe(true);
    });

    it('uses unique keys and labels without digits', () => {
        const tabs = [...TOKEN_TABS.visible, ...TOKEN_TABS.more];
        const keys = tabs.map(({ key }) => key);

        expect(new Set(keys).size).toBe(keys.length);
        expect(tabs.every(({ label }) => !/\d/.test(label))).toBe(true);
    });

    it('matches the complete token list-key contract', () => {
        const listKeys = [...TOKEN_TABS.visible, ...TOKEN_TABS.more]
            .map(({ key }) => key)
            .filter((key) => key !== 'overview' && key !== 'details');

        expect(listKeys).toEqual(TOKEN_LIST_KEYS);
    });
});
