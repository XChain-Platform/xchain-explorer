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

import { ADDRESS_TABS } from '../../src/pages/address/addressTabs.js';

const expectedVisible = [
    { key: 'balances', label: 'Balances' },
    { key: 'history', label: 'History' },
    { key: 'debits', label: 'Debits' },
    { key: 'credits', label: 'Credits' },
    { key: 'fees', label: 'Fees' },
    { key: 'executions', label: 'Executions' },
    { key: 'sends', label: 'Sends' },
    { key: 'escrows', label: 'Escrows' }
];

const expectedMore = [
    { key: 'mints', label: 'Mints' },
    { key: 'issues', label: 'Issues' },
    { key: 'batches', label: 'Batches' },
    { key: 'dividends', label: 'Dividends' },
    { key: 'dispensers', label: 'Dispensers' },
    { key: 'orders', label: 'Orders' },
    { key: 'destroys', label: 'Destroys' },
    { key: 'dispenses', label: 'Dispenses' },
    { key: 'messages', label: 'Messages' },
    { key: 'airdrops', label: 'Airdrops' },
    { key: 'broadcasts', label: 'Broadcasts' },
    { key: 'links', label: 'Links' },
    { key: 'lists', label: 'Lists' },
    { key: 'stakes', label: 'Stakes' },
    { key: 'delegations', label: 'Delegations' },
    { key: 'rewards', label: 'Rewards' },
    { key: 'order_matches', label: 'Order matches' },
    { key: 'sleeps', label: 'Sleeps' },
    { key: 'swaps', label: 'Swaps' },
    { key: 'votes', label: 'Votes' },
    { key: 'contracts', label: 'Contracts' },
    { key: 'callbacks', label: 'Callbacks' },
    { key: 'sweeps', label: 'Sweeps' },
    { key: 'files', label: 'Files' },
    { key: 'addresses', label: 'Addresses' }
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
