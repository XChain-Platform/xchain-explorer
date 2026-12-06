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

describe('More panel layout', () => {
    it('packs groups into columns without a row-aligned grid', async () => {
        const css = await readPartStyles('morePanel.module.css');
        const topLevelCss = css.slice(0, css.indexOf('@media (max-width: 720px)'));
        const panelRule = topLevelCss.match(/^\.panel\s*\{([^}]*)\}/m)?.[1] ?? '';
        const groupsRule = topLevelCss.match(/^\.groups\s*\{([^}]*)\}/m)?.[1] ?? '';
        const groupRule = topLevelCss.match(/^\.group\s*\{([^}]*)\}/m)?.[1] ?? '';

        expect(panelRule).toMatch(/width:[^;]*var\(--more-columns, 3\) \* 14rem[^;]*42rem/);
        expect(groupsRule).toMatch(/columns:\s*var\(--more-columns, 3\) 12rem/);
        expect(groupsRule).not.toMatch(/display:\s*grid/);
        expect(groupRule).toMatch(/break-inside:\s*avoid/);
    });

    it('uses one column at phone widths', async () => {
        const css = await readPartStyles('morePanel.module.css');
        const phoneMedia = css.slice(css.indexOf('@media (max-width: 720px)'));
        const groupsRule = phoneMedia.match(/^\s*\.groups\s*\{([^}]*)\}/m)?.[1] ?? '';

        expect(phoneMedia).toContain('@media (max-width: 720px)');
        expect(groupsRule).toMatch(/columns:\s*1/);
    });
});
