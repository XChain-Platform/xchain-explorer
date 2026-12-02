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
    resolve(process.cwd(), 'web/src/pages/home/home.module.css'),
    'utf8',
);
const topLevelStyles = source.slice(0, source.indexOf('@media'));

function rule(selector) {
    return topLevelStyles.match(new RegExp(`\\.${selector}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
}

describe('home card spacing', () => {
    it('keeps every top-level card gap at the compact spacing token', () => {
        const statsRule = rule('stats');
        const listsRule = rule('lists');

        expect(statsRule).toContain('gap: var(--xc-space-2);');
        expect(statsRule).toContain('margin-bottom: var(--xc-space-2);');
        expect(listsRule).toContain('gap: var(--xc-space-2);');
    });
});
