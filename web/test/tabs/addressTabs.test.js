// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    Activity, ArrowLeftRight, BookOpen, FileCode, FolderOpen, Landmark,
    LayoutDashboard,
} from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { ADDRESS_TABS } from '../../src/pages/address/addressTabs.js';

const groups = {
    overview: {
        group: 'overview',
        groupLabel: 'Overview',
        groupIcon: LayoutDashboard,
    },
    ledger: {
        group: 'ledger',
        groupLabel: 'Ledger',
        groupIcon: BookOpen,
    },
    activity: {
        group: 'activity',
        groupLabel: 'Activity',
        groupIcon: Activity,
    },
    trading: {
        group: 'trading',
        groupLabel: 'Trading',
        groupIcon: ArrowLeftRight,
    },
    stakingGovernance: {
        group: 'staking-governance',
        groupLabel: 'Staking and governance',
        groupIcon: Landmark,
    },
    contracts: {
        group: 'contracts',
        groupLabel: 'Contracts',
        groupIcon: FileCode,
    },
    content: {
        group: 'content',
        groupLabel: 'Content',
        groupIcon: FolderOpen,
    },
};

function expectedTab(key, label, group) {
    return { key, label, ...group };
}

const expectedVisible = [
    expectedTab('balances', 'Balances', groups.overview),
    expectedTab('history', 'History', groups.overview),
    expectedTab('debits', 'Debits', groups.ledger),
    expectedTab('credits', 'Credits', groups.ledger),
    expectedTab('fees', 'Fees', groups.ledger),
    expectedTab('executions', 'Executions', groups.contracts),
    expectedTab('sends', 'Sends', groups.activity),
    expectedTab('escrows', 'Escrows', groups.ledger)
];

const expectedMore = [
    expectedTab('mints', 'Mints', groups.activity),
    expectedTab('issues', 'Issues', groups.activity),
    expectedTab('batches', 'Batches', groups.activity),
    expectedTab('dividends', 'Dividends', groups.activity),
    expectedTab('dispensers', 'Dispensers', groups.trading),
    expectedTab('orders', 'Orders', groups.trading),
    expectedTab('destroys', 'Destroys', groups.activity),
    expectedTab('dispenses', 'Dispenses', groups.trading),
    expectedTab('messages', 'Messages', groups.content),
    expectedTab('airdrops', 'Airdrops', groups.activity),
    expectedTab('broadcasts', 'Broadcasts', groups.content),
    expectedTab('links', 'Links', groups.content),
    expectedTab('lists', 'Lists', groups.content),
    expectedTab('stakes', 'Stakes', groups.stakingGovernance),
    expectedTab('delegations', 'Delegations', groups.stakingGovernance),
    expectedTab('rewards', 'Rewards', groups.stakingGovernance),
    expectedTab('order_matches', 'Order matches', groups.trading),
    expectedTab('sleeps', 'Sleeps', groups.activity),
    expectedTab('swaps', 'Swaps', groups.trading),
    expectedTab('votes', 'Votes', groups.stakingGovernance),
    expectedTab('contracts', 'Contracts', groups.contracts),
    expectedTab('callbacks', 'Callbacks', groups.activity),
    expectedTab('sweeps', 'Sweeps', groups.activity),
    expectedTab('files', 'Files', groups.content),
    expectedTab('addresses', 'Addresses', groups.content)
];

const addressListKeys = [
    'balances',
    'history',
    'debits',
    'credits',
    'fees',
    'executions',
    'sends',
    'escrows',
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
    'addresses'
];

describe('address tabs', () => {
    it('keeps the eight visible tabs in their ruled order', () => {
        expect(ADDRESS_TABS.visible).toEqual(expectedVisible);
        expect(ADDRESS_TABS.visible).toHaveLength(8);
        expect(ADDRESS_TABS.visible[0].key).toBe('balances');
    });

    it('keeps the twenty-five More tabs in their ruled order', () => {
        expect(ADDRESS_TABS.more).toEqual(expectedMore);
        expect(ADDRESS_TABS.more).toHaveLength(25);
    });

    it('uses each tab key exactly once', () => {
        const keys = [...ADDRESS_TABS.visible, ...ADDRESS_TABS.more].map(({ key }) => key);

        expect(new Set(keys).size).toBe(keys.length);
    });

    it('uses labels without digits', () => {
        const labels = [...ADDRESS_TABS.visible, ...ADDRESS_TABS.more].map(({ label }) => label);

        expect(labels.every((label) => !/\d/.test(label))).toBe(true);
    });

    it('matches the complete address list key set', () => {
        const keys = [...ADDRESS_TABS.visible, ...ADDRESS_TABS.more].map(({ key }) => key);

        expect(keys).toHaveLength(33);
        expect(keys).toEqual(addressListKeys);
    });

    it('is frozen at every level', () => {
        expect(Object.isFrozen(ADDRESS_TABS)).toBe(true);
        expect(Object.isFrozen(ADDRESS_TABS.visible)).toBe(true);
        expect(Object.isFrozen(ADDRESS_TABS.more)).toBe(true);
        expect([...ADDRESS_TABS.visible, ...ADDRESS_TABS.more].every(Object.isFrozen)).toBe(true);
    });
});
