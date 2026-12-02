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

import { readStripGeometry } from '../../src/parts/TabBar.jsx';
import { hiddenTabIds } from '../../src/parts/tabOverflow.js';

function mockDimension(element, name, value) {
    Object.defineProperty(element, name, { configurable: true, value });
}

describe('readStripGeometry', () => {
    it('reads visibility from the scrolled strip instead of the inner tablist', () => {
        const container = document.createElement('div');
        const tablist = document.createElement('div');
        tablist.setAttribute('role', 'tablist');
        container.append(tablist);

        const definitions = [
            { id: 'overview', left: 0, width: 100 },
            { id: 'history', left: 100, width: 120 },
            { id: 'subtokens', left: 220, width: 140 },
        ];
        const tabs = definitions.map(({ left, width }) => {
            const tab = document.createElement('button');
            tab.setAttribute('role', 'tab');
            mockDimension(tab, 'offsetLeft', left);
            mockDimension(tab, 'offsetWidth', width);
            tablist.append(tab);
            return tab;
        });
        mockDimension(tablist, 'offsetLeft', 0);
        mockDimension(container, 'clientWidth', 140);
        container.scrollLeft = 220;

        const geometry = readStripGeometry(container, tabs);
        const hidden = hiddenTabIds({
            ...geometry,
            tabs: geometry.tabs.map((tab, index) => ({
                ...tab,
                id: definitions[index].id,
            })),
        });

        expect(geometry).toMatchObject({ scrollLeft: 220, viewportLeft: 220, width: 140 });
        expect(geometry.tabs).toHaveLength(definitions.length);
        expect(geometry.tabs[0]).toEqual({ left: 0, width: 100 });
        expect(geometry.tabs[2]).toEqual({ left: 220, width: 140 });
        expect(hidden).toEqual(['overview', 'history']);
        expect(hidden).not.toContain('subtokens');
    });
});
