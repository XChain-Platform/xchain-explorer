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
import { TOKEN_DATA_TABS, TOKEN_TABS } from '../../src/pages/token/tokenTabs.js';

const tokenTabs = [...TOKEN_TABS.visible, ...TOKEN_TABS.more];
const tokenDataTabs = [...TOKEN_DATA_TABS.visible, ...TOKEN_DATA_TABS.more];
const addressTabs = [...ADDRESS_TABS.visible, ...ADDRESS_TABS.more];

function isComponent(icon) {
    return typeof icon === 'function' || (typeof icon === 'object' && icon !== null);
}

describe('tab icons', () => {
    it('assigns a component to every token and address tab', () => {
        expect(tokenTabs.every(({ icon }) => isComponent(icon))).toBe(true);
        expect(tokenDataTabs.every(({ icon }) => isComponent(icon))).toBe(true);
        expect(addressTabs.every(({ icon }) => isComponent(icon))).toBe(true);
    });

    it('uses the same component for keys shared by both pages', () => {
        const addressIcons = new Map(addressTabs.map(({ key, icon }) => [key, icon]));
        const sharedTabs = tokenTabs.filter(({ key }) => addressIcons.has(key));

        expect(sharedTabs.length).toBeGreaterThan(0);
        for (const { key, icon } of sharedTabs) {
            expect(icon, key).toBe(addressIcons.get(key));
        }
    });
});
