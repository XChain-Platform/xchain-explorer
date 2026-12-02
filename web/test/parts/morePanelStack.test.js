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
import { describe, expect, it } from 'vitest';

const testDir = dirname(fileURLToPath(import.meta.url));

async function readPartStyles(file) {
    return readFile(join(testDir, `../../src/parts/${file}`), 'utf8');
}

describe('More panel stacking', () => {
    it('keeps the menu anchor above page content without bottom-sheet positioning', async () => {
        const css = await readPartStyles('parts.module.css');
        const menuRules = [...css.matchAll(/^\s*\.moreMenu\s*\{([^}]*)\}/gm)]
            .map((match) => match[1]);
        const declarations = menuRules.join('\n');
        const zIndex = Number(menuRules[0]?.match(/z-index:\s*(\d+)/)?.[1]);

        expect(menuRules.length).toBeGreaterThan(0);
        expect(declarations).not.toMatch(/position:\s*fixed/);
        expect(declarations).not.toMatch(/^\s*bottom\s*:/m);
        expect(zIndex).toBeGreaterThanOrEqual(40);
    });

    it('keeps the phone panel absolute and inset from the viewport edges', async () => {
        const css = await readPartStyles('morePanel.module.css');
        const phoneMedia = css.slice(css.indexOf('@media (max-width: 720px)'));
        const panelRule = phoneMedia.match(/^\s*\.panel\s*\{([^}]*)\}/m)?.[1] ?? '';

        expect(phoneMedia).toContain('@media (max-width: 720px)');
        expect(panelRule).not.toMatch(/position:\s*fixed/);
        expect(panelRule).toMatch(/width:\s*calc\(100vw - 2 \* var\(--xc-space-2\)\)/);
        expect(panelRule).toMatch(/right:\s*calc\(-1 \* var\(--xc-space-2\)\)/);
    });
});
