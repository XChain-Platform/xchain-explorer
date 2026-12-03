// @vitest-environment node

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

import { safeUrl } from '../../src/tis/safeUrl.js';

describe('safeUrl', () => {
    it('keeps and normalizes valid HTTPS URLs', () => {
        expect(safeUrl('https://example.org/x')).toBe('https://example.org/x');
        expect(safeUrl('  HTTPS://Example.org/x  ')).toBe('https://example.org/x');
    });

    it.each([
        'http://example.org/x',
        'javascript:alert(1)',
        'JaVaScRiPt:alert(1)',
        'data:text/html,x',
        'blob:https://example.org/1',
        '//example.org/x',
        'x/y',
        'https://',
        ''
    ])('rejects unsafe or incomplete string %j', (value) => {
        expect(safeUrl(value)).toBeNull();
    });

    it.each([null, 5, {}])('rejects non-string value %j', (value) => {
        expect(safeUrl(value)).toBeNull();
    });

    it('accepts absolute file paths only when the supplied predicate does', () => {
        const value = '/TBTC/files/7/raw';

        expect(safeUrl(value)).toBeNull();
        expect(safeUrl(value, () => false)).toBeNull();
        expect(safeUrl(value, () => true)).toBe(value);
    });

    it.each(['/a:b', '//x'])('rejects invalid absolute path %j before approval', (value) => {
        expect(safeUrl(value, () => true)).toBeNull();
    });

    it('does not embed frozen endpoint paths', () => {
        const source = readFileSync(
            new URL('../../src/tis/safeUrl.js', import.meta.url),
            'utf8'
        );

        expect(source).not.toContain('/api/');
        expect(source).not.toContain('/icon/');
        expect(source).not.toContain('/relay');
    });
});
