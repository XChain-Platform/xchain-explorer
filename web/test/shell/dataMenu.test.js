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
import { describe, expect, it } from 'vitest';

import { DATA_MENU } from '../../src/shell/dataMenu.js';

const templatePath = new URL('../../../src/content/components/nav/template.html', import.meta.url);
const template = readFileSync(templatePath, 'utf8');
const dataMenuBlock = template.match(
    /<li class="nav-item dropdown d-none" id="data-menu">([\s\S]*?)(?=<li class="nav-item" id="api-menu">)/,
)?.[1];

function decodeLabel(label) {
    return label.replaceAll('&amp;', '&').trim();
}

function parseItem(anchor) {
    const path = anchor.match(/href="\/\{COIN\}\/([^"]+)"/)?.[1];
    const label = anchor.match(/<\/i>\s*([^<]+)/)?.[1];

    return { label: decodeLabel(label), path };
}

function parseTemplateMenu(block) {
    const historyAnchor = block.match(/<a class="dropdown-item rounded fw-semibold mb-1"[\s\S]*?<\/a>/)?.[0];
    const groups = [...block.matchAll(/<div class="xc-navmega-group">([\s\S]*?)<\/div>/g)].map(
        ([, group]) => ({
            label: decodeLabel(group.match(/<h6 class="dropdown-header">([^<]+)<\/h6>/)?.[1]),
            items: [...group.matchAll(/<a class="dropdown-item rounded"[\s\S]*?<\/a>/g)].map(
                ([anchor]) => parseItem(anchor),
            ),
        }),
    );

    return { history: parseItem(historyAnchor), groups };
}

describe('DATA_MENU', () => {
    it('matches every legacy Data menu entry in order', () => {
        expect(dataMenuBlock).toBeDefined();

        const expectedMenu = parseTemplateMenu(dataMenuBlock);
        const itemCount = 1 + expectedMenu.groups.reduce((total, group) => total + group.items.length, 0);

        expect(DATA_MENU.history).toEqual({ label: 'History', path: 'history' });
        expect(DATA_MENU.groups).toHaveLength(13);
        expect(DATA_MENU.groups.map(({ label }) => label)).toEqual(
            expectedMenu.groups.map(({ label }) => label),
        );
        DATA_MENU.groups.forEach((group, index) => {
            expect(group.items).toEqual(expectedMenu.groups[index].items);
        });
        expect(DATA_MENU).toEqual(expectedMenu);
        expect(itemCount).toBe(88);
    });
});
