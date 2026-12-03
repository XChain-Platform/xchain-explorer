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

function source(path) {
    return readFileSync(resolve(process.cwd(), path), 'utf8');
}

function mediaBlock(css, width) {
    const start = css.indexOf(`@media (max-width: ${width}px) {`);
    if (start < 0) return '';
    const next = css.indexOf('@media ', start + 1);
    return css.slice(start, next < 0 ? css.length : next);
}

describe('header compact breakpoint', () => {
    it('keeps all compact header rules under 1023px', () => {
        const css = source('web/src/shell/shell.module.css');
        const compact = mediaBlock(css, 1023);

        [
            '.headerInner',
            '.navigation',
            '.brand',
            '.search',
            '.search input',
            '.search button',
            '.searchIcon',
            '.settingsSlot',
        ].forEach((selector) => expect(compact).toContain(selector));
        expect(compact).not.toContain('.main');
    });

    it('keeps compact main padding under 720px', () => {
        const css = source('web/src/shell/shell.module.css');
        const phone = mediaBlock(css, 720);

        expect(phone).toMatch(/\.main\s*\{[^}]*padding:\s*var\(--xc-space-2\)/s);
        expect(phone).not.toContain('.headerInner');
    });

    it('uses the 1023px compact query in TopMenu', () => {
        const topMenu = source('web/src/shell/TopMenu.jsx');

        expect(topMenu).toContain("const PHONE_QUERY = '(max-width: 1023px)';");
        expect(topMenu).not.toContain('(max-width: 720px)');
    });
});
