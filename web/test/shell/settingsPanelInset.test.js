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

const source = readFileSync(
    resolve(process.cwd(), 'web/src/shell/settingsMenu.module.css'),
    'utf8',
);

function phonePanelRule() {
    const phoneStyles = source.slice(source.indexOf('@media (max-width: 720px)'));
    return phoneStyles.match(/\.panel\s*\{([^}]*)\}/)?.[1] ?? '';
}

describe('settings panel phone inset', () => {
    it('keeps the dropdown inset below the header', () => {
        const rule = phonePanelRule();

        expect(rule).toContain('top: calc(var(--settings-panel-top) + var(--xc-space-2));');
        expect(rule).toContain('right: var(--xc-space-3);');
        expect(rule).toContain('left: var(--xc-space-3);');
        expect(rule).toContain('width: auto;');
        expect(rule).toContain(
            'max-height: calc(100vh - var(--settings-panel-top) - var(--xc-space-2));',
        );
    });

    it('does not restore edge-to-edge phone styles', () => {
        const rule = phonePanelRule();

        expect(rule).not.toBe('');
        expect(rule).not.toMatch(/100vw/);
        expect(rule).not.toMatch(/(?:^|;)\s*left\s*:\s*0\s*;/);
        expect(rule).not.toMatch(/(?:^|;)\s*right\s*:\s*0\s*;/);
        expect(rule).not.toMatch(/border-radius\s*:\s*0\s*;/);
    });
});
