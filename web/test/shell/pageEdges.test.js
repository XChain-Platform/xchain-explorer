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

const PAGE_STYLES = [
    ['home', '../../src/pages/home/home.module.css', 'main'],
    ['token', '../../src/pages/token/token.module.css', 'page'],
    ['address', '../../src/pages/address/address.module.css', 'page'],
    ['transaction', '../../src/pages/tx/tx.module.css', 'main'],
    ['action', '../../src/pages/action/action.module.css', 'page'],
];

function wrapperDeclarations(path, className) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    const rule = new RegExp(`(?:^|\\n)\\s*\\.${className}\\s*\\{([^}]*)\\}`, 'g');

    return [...source.matchAll(rule)].flatMap(([, block]) => (
        [...block.matchAll(/^\s*([\w-]+)\s*:/gm)].map(([, property]) => property)
    ));
}

describe('page wrapper edges', () => {
    it.each(PAGE_STYLES)('%s wrapper does not add horizontal padding', (_, path, className) => {
        const declarations = wrapperDeclarations(path, className);
        const horizontalPadding = declarations.filter((property) => (
            property === 'padding'
            || property === 'padding-left'
            || property === 'padding-right'
            || property.startsWith('padding-inline')
        ));

        expect(declarations).not.toEqual([]);
        expect(horizontalPadding).toEqual([]);
    });
});
