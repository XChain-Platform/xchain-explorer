// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readdirSync, readFileSync } from 'node:fs';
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

function sourceTree(path) {
    return readdirSync(resolve(process.cwd(), path), { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => readFileSync(resolve(entry.parentPath, entry.name), 'utf8'))
        .join('\n');
}

describe('header compact breakpoint', () => {
    it('keeps all compact header rules under 1199px', () => {
        const css = source('web/src/shell/shell.module.css');
        const compact = mediaBlock(css, 1199);

        [
            '.headerInner',
            '.navigation',
            '.brand',
            '.search',
            '.searchIcon',
            '.settingsSlot',
        ].forEach((selector) => expect(compact).toContain(selector));
        expect(compact).not.toContain('.search input');
        expect(compact).not.toContain('.search button');
        expect(compact).not.toContain('.main');
    });

    it('keeps compact main padding under 720px', () => {
        const css = source('web/src/shell/shell.module.css');
        const phone = mediaBlock(css, 720);

        expect(phone).toContain('.search input');
        expect(phone).toContain('.search:not(.searchOpen) button');
        expect(phone).toMatch(/\.main\s*\{[^}]*padding:\s*var\(--xc-space-2\)/s);
        expect(phone).not.toContain('.headerInner');
    });

    it('uses the 1199px compact query in TopMenu', () => {
        const topMenu = source('web/src/shell/TopMenu.jsx');

        expect(topMenu).toContain("const PHONE_QUERY = '(max-width: 1199px)';");
        expect(topMenu).not.toContain('(max-width: 720px)');
    });

    it('rejects stale compact breakpoints across shell source and tests', () => {
        const staleBreakpoint = ['1023', 'px'].join('');
        const shellFiles = [
            sourceTree('web/src/shell'),
            sourceTree('web/test/shell'),
        ].join('\n');

        expect(shellFiles).not.toContain(staleBreakpoint);
    });
});
