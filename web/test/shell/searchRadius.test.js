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
import { describe, expect, it } from 'vitest';

const stylesheet = readFileSync(
    new URL('../../src/shell/shell.module.css', import.meta.url),
    'utf8',
);

function declarationsFor(selector) {
    return [...stylesheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(([, selectors]) => selectors.split(',').some((item) => item.trim() === selector))
        .map(([, , declarations]) => declarations)
        .join('\n');
}

describe('header search radius', () => {
    it('uses the medium radius instead of the pill radius', () => {
        const declarations = declarationsFor('.search');

        expect(declarations).toContain('border-radius: var(--xc-radius-md)');
        expect(declarations).not.toContain('--xc-radius-pill');
    });

    it('uses an 8px search-to-settings gap only in the wide header', () => {
        const compactHeaderStart = stylesheet.indexOf('@media (max-width: 1199px)');
        const compactHeaderEnd = stylesheet.indexOf('@media (max-width: 720px)');
        const wideHeader = stylesheet.slice(0, compactHeaderStart);
        const compactHeader = stylesheet.slice(compactHeaderStart, compactHeaderEnd);
        const searchToSettingsRule = /\.search\s*\+\s*\.settingsSlot\s*\{([^}]*)\}/;

        expect(wideHeader.match(searchToSettingsRule)?.[1]).toContain(
            'margin-left: calc(var(--xc-space-2) - var(--xc-space-4))',
        );
        expect(compactHeader.match(searchToSettingsRule)?.[1]).toContain('margin-left: 0');
    });

    it('uses a 300px flexible basis in the wide header', () => {
        const compactHeaderStart = stylesheet.indexOf('@media (max-width: 1199px)');
        const wideHeader = stylesheet.slice(0, compactHeaderStart);
        const searchRule = wideHeader.match(/\.search\s*\{([^}]*)\}/)?.[1] || '';

        expect(searchRule).toContain('flex: 0 1 300px');
        expect(searchRule).toContain('min-width: 200px');
        expect(searchRule).toContain('margin-left: auto');
    });

    it('styles the submit control as a muted icon button with accent interaction states', () => {
        const button = declarationsFor('.search button');
        const hover = declarationsFor('.search button:hover');
        const focus = declarationsFor('.search button:focus-visible');

        expect(button).toContain('border: 0');
        expect(button).toContain('background: transparent');
        expect(button).toContain('color: var(--xc-text-muted)');
        expect(hover).toContain('color: var(--xc-accent-text)');
        expect(focus).toContain('color: var(--xc-accent-text)');
    });
});
