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

import {
    ADDRESS_COUNT_SKIP,
    TOKEN_COUNT_SKIP,
    countKeys,
    tabCountState,
} from '../../src/lists/countPlan.js';
import { TOKEN_TABS } from '../../src/pages/token/tokenTabs.js';

const ADDRESS_VISIBLE_TABS = [
    { key: 'balances' },
    { key: 'history' },
    { key: 'debits' },
    { key: 'credits' },
    { key: 'fees' },
    { key: 'executions' },
    { key: 'sends' },
    { key: 'escrows' },
];

const ADDRESS_MORE_TABS = [
    { key: 'mints' },
    { key: 'issues' },
    { key: 'batches' },
    { key: 'dividends' },
    { key: 'dispensers' },
    { key: 'orders' },
    { key: 'destroys' },
    { key: 'dispenses' },
    { key: 'messages' },
    { key: 'airdrops' },
    { key: 'broadcasts' },
    { key: 'links' },
    { key: 'lists' },
    { key: 'stakes' },
    { key: 'delegations' },
    { key: 'rewards' },
    { key: 'order_matches' },
    { key: 'sleeps' },
    { key: 'swaps' },
    { key: 'votes' },
    { key: 'contracts' },
    { key: 'callbacks' },
    { key: 'sweeps' },
    { key: 'files' },
    { key: 'addresses' },
];

describe('countKeys', () => {
    it('plans the five token counts read on load', () => {
        expect(countKeys(TOKEN_TABS.visible, TOKEN_COUNT_SKIP.load)).toEqual([
            'history',
            'holders',
            'mints',
            'sends',
            'issues',
        ]);
    });

    it('plans the seventeen token counts read on first opening More', () => {
        expect(countKeys(TOKEN_TABS.more, TOKEN_COUNT_SKIP.more)).toEqual([
            'fees',
            'orders',
            'bridge-transfers',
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
        ]);
    });

    it('plans the seven address counts read on load', () => {
        expect(countKeys(ADDRESS_VISIBLE_TABS, ADDRESS_COUNT_SKIP.load)).toEqual([
            'history',
            'debits',
            'credits',
            'fees',
            'executions',
            'sends',
            'escrows',
        ]);
    });

    it('plans all twenty-five address counts read on first opening More', () => {
        expect(countKeys(ADDRESS_MORE_TABS, ADDRESS_COUNT_SKIP.more)).toEqual([
            'mints',
            'issues',
            'batches',
            'dividends',
            'dispensers',
            'orders',
            'destroys',
            'dispenses',
            'messages',
            'airdrops',
            'broadcasts',
            'links',
            'lists',
            'stakes',
            'delegations',
            'rewards',
            'order_matches',
            'sleeps',
            'swaps',
            'votes',
            'contracts',
            'callbacks',
            'sweeps',
            'files',
            'addresses',
        ]);
    });

    it('ignores a skip key absent from the tabs', () => {
        expect(countKeys([{ key: 'history' }], ['missing'])).toEqual(['history']);
    });

    it('exports frozen request plans', () => {
        expect(TOKEN_COUNT_SKIP).toEqual({
            load: ['overview', 'details'],
            more: ['markets'],
        });
        expect(ADDRESS_COUNT_SKIP).toEqual({
            load: ['balances'],
            more: [],
        });
        expect([
            TOKEN_COUNT_SKIP,
            TOKEN_COUNT_SKIP.load,
            TOKEN_COUNT_SKIP.more,
            ADDRESS_COUNT_SKIP,
            ADDRESS_COUNT_SKIP.load,
            ADDRESS_COUNT_SKIP.more,
        ].every(Object.isFrozen)).toBe(true);
    });
});

describe('tabCountState', () => {
    it.each([
        [0, { count: 0, dimmed: true }],
        [3, { count: 3, dimmed: false }],
    ])('reports a read count of %i', (count, expected) => {
        expect(tabCountState({ history: count }, 'history')).toEqual(expected);
    });

    it('reports an unread key without dimming it', () => {
        expect(tabCountState({ history: 3 }, 'holders')).toEqual({
            count: null,
            dimmed: false,
        });
    });
});
