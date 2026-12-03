// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

// @vitest-environment node

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const stylesheet = readFileSync(
    resolve(process.cwd(), 'web/src/shell/topMenu.module.css'),
    'utf8',
);
const topMenu = readFileSync(
    resolve(process.cwd(), 'web/src/shell/TopMenu.jsx'),
    'utf8',
);

function declarationsFor(selector) {
    return [...stylesheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(([, selectors]) => selectors.split(',').some((item) => item.trim() === selector))
        .map(([, , declarations]) => declarations)
        .join('\n');
}

describe('mega menu spacing', () => {
    it.each(['.megaMenu', '.taskColumns', '.taskColumn'])(
        'uses the component gap for %s',
        (selector) => {
            const declarations = declarationsFor(selector);

            expect(declarations).toContain('gap: var(--xc-space-2)');
        },
    );

    it('uses the component gap for the panel edge', () => {
        expect(declarationsFor('.megaMenu')).toContain('padding: var(--xc-space-2)');
    });

    it('fits the box widths, borders, and component gaps', () => {
        const columns = 3;
        const expectedWidth = 2 * 8 + 2 * 1 + 250 + 8
            + columns * 248 + (columns - 1) * 8;
        const widthFormula = 268 + columns * 256;

        expect(widthFormula).toBe(expectedWidth);
        expect(topMenu.match(/268 \+ [^\n]+\.columns\.length \* 256/g)).toHaveLength(2);
        expect(topMenu).toContain("'--task-menu-width': `${268 + menu.columns.length * 256}px`");
    });
});
