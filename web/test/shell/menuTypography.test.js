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
    new URL('../../src/shell/topMenu.module.css', import.meta.url),
    'utf8',
);

function declarationsFor(selector) {
    return [...stylesheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(([, selectors]) => selectors.split(',').some((item) => item.trim() === selector))
        .map(([, , declarations]) => declarations)
        .join('\n');
}

describe('menu typography', () => {
    it('uses body-sized top-level menu links', () => {
        expect(declarationsFor('.menuLink')).toContain('font-size: var(--xc-text-md)');
    });

    it('draws each task group as a muted box', () => {
        const declarations = declarationsFor('.taskColumn section');

        expect(declarations).toContain('padding: 12px 8px');
        expect(declarations).toContain('border-radius: var(--xc-radius-lg)');
        expect(declarations).toContain('background: var(--xc-bg-muted)');
    });

    it('styles task headings as compact muted labels', () => {
        const declarations = declarationsFor('.taskColumn h3');

        expect(declarations).toContain('font-size: var(--xc-text-xs)');
        expect(declarations).toContain('font-weight: 700');
        expect(declarations).toContain('text-transform: uppercase');
        expect(declarations).toContain('letter-spacing: 0.06em');
        expect(declarations).toContain('color: var(--xc-text-muted)');
        expect(declarations).toContain('padding: 0 10px var(--xc-space-2)');
    });

    it('styles task links as full-size interactive rows', () => {
        const declarations = declarationsFor('.taskColumn a');
        const hoverDeclarations = declarationsFor('.taskColumn a:hover');
        const focusDeclarations = declarationsFor('.taskColumn a:focus-visible');

        expect(declarations).toContain('font-size: var(--xc-text-md)');
        expect(declarations).toContain('font-weight: 500');
        expect(declarations).toContain('color: var(--xc-text)');
        expect(declarations).toContain('padding: 7px 10px');
        expect(declarations).toContain('border-radius: var(--xc-radius-md)');
        expect(hoverDeclarations).toContain('background: var(--xc-surface)');
        expect(hoverDeclarations).toContain('color: var(--xc-link)');
        expect(focusDeclarations).toContain('background: var(--xc-surface)');
        expect(focusDeclarations).toContain('color: var(--xc-link)');
    });
});
