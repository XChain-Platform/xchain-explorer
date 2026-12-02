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

import {
    Activity, ArrowLeftRight, BookOpen, ChartPie, FileCode, FolderOpen, Landmark,
    LayoutDashboard,
} from 'lucide-react';
import { describe, expect, it } from 'vitest';

import {
    ADDRESS_TAB_GROUPS,
    ADDRESS_TABS,
} from '../../src/pages/address/addressTabs.js';
import {
    TOKEN_TAB_GROUPS,
    TOKEN_TABS,
} from '../../src/pages/token/tokenTabs.js';

const TOKEN_GROUPS = [
    ['overview', 'Overview', LayoutDashboard, ['overview', 'details', 'history']],
    [
        'activity',
        'Activity',
        Activity,
        ['mints', 'sends', 'issues', 'bridge-transfers', 'airdrops', 'destroys',
            'callbacks', 'sleeps', 'fees'],
    ],
    [
        'trading',
        'Trading',
        ArrowLeftRight,
        ['markets', 'prices', 'orders', 'order_matches', 'dispensers', 'dispenses',
            'swaps', 'swap_matches'],
    ],
    [
        'holders-supply',
        'Holders and supply',
        ChartPie,
        ['holders', 'dividends', 'subtokens'],
    ],
    ['content', 'Content', FolderOpen, ['files', 'links']],
];

const ADDRESS_GROUPS = [
    ['overview', 'Overview', LayoutDashboard, ['balances', 'history']],
    ['ledger', 'Ledger', BookOpen, ['debits', 'credits', 'fees', 'escrows']],
    [
        'activity',
        'Activity',
        Activity,
        ['sends', 'mints', 'issues', 'destroys', 'airdrops', 'dividends', 'sweeps',
            'callbacks', 'sleeps', 'batches'],
    ],
    [
        'trading',
        'Trading',
        ArrowLeftRight,
        ['orders', 'order_matches', 'dispensers', 'dispenses', 'swaps'],
    ],
    [
        'staking-governance',
        'Staking and governance',
        Landmark,
        ['stakes', 'delegations', 'rewards', 'votes'],
    ],
    ['contracts', 'Contracts', FileCode, ['contracts', 'executions']],
    [
        'content',
        'Content',
        FolderOpen,
        ['messages', 'broadcasts', 'files', 'links', 'lists', 'addresses'],
    ],
];

function expectGroups(tabLists, tabGroups, groups, expectedOrder) {
    const tabs = [...tabLists.visible, ...tabLists.more];
    const tabsByKey = new Map(tabs.map((tab) => [tab.key, tab]));
    const groupedKeys = groups.flatMap(([, , , keys]) => keys);

    expect(Object.hasOwn(tabLists.visible, 'asymmetricMatch')).toBe(false);
    expect(Object.hasOwn(tabLists.more, 'asymmetricMatch')).toBe(false);
    expect(tabGroups.map(({ group }) => group)).toEqual(expectedOrder);
    expect(tabGroups).toEqual(groups.map(([group, groupLabel, groupIcon]) => ({
        group,
        groupLabel,
        groupIcon,
    })));
    expect(new Set(groupedKeys).size).toBe(groupedKeys.length);
    expect(new Set(groupedKeys)).toEqual(new Set(tabsByKey.keys()));

    for (const [group, groupLabel, groupIcon, keys] of groups) {
        for (const key of keys) {
            const tab = tabsByKey.get(key);
            expect(tab).toMatchObject({ group, groupLabel, groupIcon });
        }
    }

    for (const tab of tabs) {
        expect(Object.keys(tab)).toEqual([
            'key', 'label', 'group', 'groupLabel', 'groupIcon',
        ]);
    }
}

describe('tab groups', () => {
    it('assigns every token tab to exactly one ordered group', () => {
        expectGroups(TOKEN_TABS, TOKEN_TAB_GROUPS, TOKEN_GROUPS, [
            'overview', 'activity', 'trading', 'holders-supply', 'content',
        ]);
    });

    it('assigns every address tab to exactly one ordered group', () => {
        expectGroups(ADDRESS_TABS, ADDRESS_TAB_GROUPS, ADDRESS_GROUPS, [
            'overview', 'ledger', 'activity', 'trading', 'staking-governance',
            'contracts', 'content',
        ]);
    });
});
