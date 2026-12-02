// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DATA_MENU, DATA_MENU_ITEM_COUNT } from '../../src/shell/dataMenu.js';

const tradingGroups = {
    Orders: [
        'Markets', 'Orders', 'Order Matches', 'Order Expirations',
        'Order Cancellations', 'Order Edits',
    ],
    Swaps: [
        'Swaps', 'Swap Matches', 'Swap Expirations', 'Swap Cancellations', 'Swap Edits',
    ],
    Dispensers: [
        'Dispensers', 'Dispenses', 'Dispenser Expirations', 'Dispenser Closes',
        'Dispenser Cancellations', 'Dispenser Edits',
    ],
    Coinpay: ['Coinpay Obligations', 'Coinpay Settlements', 'Coinpay Expirations'],
};

describe('Data menu layout', () => {
    it('splits Trading into four focused groups without changing the item count', () => {
        expect(DATA_MENU.groups.some(({ label }) => label === 'Trading')).toBe(false);

        Object.entries(tradingGroups).forEach(([label, expectedItems]) => {
            const group = DATA_MENU.groups.find((entry) => entry.label === label);
            expect(group?.items.map((item) => item.label)).toEqual(expectedItems);
        });

        expect(DATA_MENU.groups).toHaveLength(16);
        expect(DATA_MENU_ITEM_COUNT).toBe(88);
    });

    it('assigns an icon to History, every group and every item', () => {
        expect(DATA_MENU.history.icon).toBeTruthy();
        DATA_MENU.groups.forEach((group) => {
            expect(group.icon, group.label).toBeTruthy();
            group.items.forEach((item) => {
                expect(item.icon, `${group.label}: ${item.label}`).toBeTruthy();
            });
        });
    });

    it('balances desktop groups into four columns and keeps phone groups in one', () => {
        const css = readFileSync(
            resolve(process.cwd(), 'web/src/shell/topMenu.module.css'),
            'utf8',
        );

        expect(css).toMatch(/\.columns\s*{[^}]*columns:\s*4;/s);
        expect(css).toMatch(/\.columns section\s*{[^}]*break-inside:\s*avoid;/s);
        expect(css).toMatch(/@media \(max-width: 720px\)[\s\S]*?\.columns\s*{[^}]*columns:\s*1;/);
    });
});
