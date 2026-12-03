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

import endpoints from '../../src/api/endpoints.json';
import {
    TOKEN_TAB_ENDPOINTS,
    TOKEN_TAB_GROUPS,
    TOKEN_TABS,
} from '../../src/pages/token/tokenTabs.js';

const EXPECTED_TABS = {
    visible: [
        { key: 'overview', label: 'Overview' },
        { key: 'details', label: 'Details' },
        { key: 'history', label: 'History' },
        { key: 'holders', label: 'Holders' },
        { key: 'mints', label: 'Mints' },
        { key: 'sends', label: 'Sends' },
        { key: 'issues', label: 'Issues' },
    ],
    more: [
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
    ],
};

const TOKEN_TAB_GROUP_NAMES = new Set(TOKEN_TAB_GROUPS.map(({ group }) => group));

function tabContract(tabs) {
    return Object.fromEntries(Object.entries(tabs).map(([section, items]) => [
        section,
        items.map(({ key, label }) => ({ key, label })),
    ]));
}

describe('TOKEN_TAB_ENDPOINTS', () => {
    it('maps every token list tab in tab order', () => {
        const listKeys = [...TOKEN_TABS.visible, ...TOKEN_TABS.more]
            .map(({ key }) => key)
            .filter((key) => key !== 'overview' && key !== 'details');

        expect(Object.keys(TOKEN_TAB_ENDPOINTS)).toEqual(listKeys);
        expect(TOKEN_TAB_ENDPOINTS).not.toHaveProperty('overview');
        expect(TOKEN_TAB_ENDPOINTS).not.toHaveProperty('details');
    });

    it('names distinct token API endpoint templates', () => {
        const endpointNames = Object.values(TOKEN_TAB_ENDPOINTS);

        for (const endpointName of endpointNames) {
            expect(endpoints).toHaveProperty(endpointName);
            expect(endpoints[endpointName]).toMatch(/^\/\{COIN\}\/api\//);
            expect(endpoints[endpointName]).toMatch(/\{(?:QUERY|TICK)\}/);
        }

        expect(new Set(endpointNames).size).toBe(endpointNames.length);
    });

    it('is frozen', () => {
        expect(Object.isFrozen(TOKEN_TAB_ENDPOINTS)).toBe(true);
    });

    it('preserves the token tab contract', () => {
        const tabs = [...TOKEN_TABS.visible, ...TOKEN_TABS.more];

        expect(tabContract(TOKEN_TABS)).toEqual(EXPECTED_TABS);
        expect(tabs.every(({ group }) => TOKEN_TAB_GROUP_NAMES.has(group))).toBe(true);
    });
});
