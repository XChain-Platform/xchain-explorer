// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

const testDir = dirname(fileURLToPath(import.meta.url));

let css;

function ruleFor(selector) {
    const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return css.match(new RegExp(`^${escapedSelector}\\s*\\{([^}]*)\\}`, 'm'))?.[1] ?? '';
}

describe('More panel typography', () => {
    beforeAll(async () => {
        css = await readFile(join(testDir, '../../src/parts/morePanel.module.css'), 'utf8');
    });

    it('presents each navigation group as a distinct muted section', () => {
        const groupRule = ruleFor('.group');

        expect(groupRule).toMatch(/padding:\s*12px 8px/);
        expect(groupRule).toMatch(/margin-bottom:\s*var\(--xc-space-3\)/);
        expect(groupRule).toMatch(/border-radius:\s*var\(--xc-radius-lg\)/);
        expect(groupRule).toMatch(/background:\s*var\(--xc-bg-muted\)/);
        expect(groupRule).toMatch(/break-inside:\s*avoid/);
    });

    it('styles group labels as compact uppercase headings', () => {
        const labelRule = ruleFor('.groupLabel');

        expect(labelRule).toMatch(/font-size:\s*var\(--xc-text-xs\)/);
        expect(labelRule).toMatch(/font-weight:\s*700/);
        expect(labelRule).toMatch(/text-transform:\s*uppercase/);
        expect(labelRule).toMatch(/letter-spacing:\s*0\.06em/);
        expect(labelRule).toMatch(/color:\s*var\(--xc-text-muted\)/);
        expect(labelRule).toMatch(/padding:\s*0 var\(--xc-space-2\) var\(--xc-space-2\)/);
    });

    it('uses menu-sized item labels and visible interaction fills', () => {
        const itemRule = ruleFor('.item');
        const itemLabelRule = ruleFor('.itemLabel');
        const interactionRule = css.match(/^\.item:hover,\s*\n\.item:focus-visible\s*\{([^}]*)\}/m)?.[1] ?? '';
        const currentRule = ruleFor('.current');

        expect(itemRule).toMatch(/font-size:\s*var\(--xc-text-md\)/);
        expect(itemLabelRule).toMatch(/font-size:\s*inherit/);
        expect(itemLabelRule).toMatch(/font-weight:\s*500/);
        expect(interactionRule).toMatch(/background:\s*var\(--xc-surface\)/);
        expect(currentRule).toMatch(/background:\s*var\(--xc-surface\)/);
        expect(currentRule).toMatch(/color:\s*var\(--xc-link\)/);
    });
});
