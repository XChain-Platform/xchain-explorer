// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';

import { isTabClear, tabKeyTarget } from '../../src/parts/tabClear.js';

function rectangle(left, right) {
    return { getBoundingClientRect: () => ({ left, right }) };
}

function strip(attributes = {}) {
    return {
        ...rectangle(0, 400),
        getAttribute: (name) => attributes[name] ?? 'false',
    };
}

describe('isTabClear', () => {
    it('recognizes a tab inside a strip without fades', () => {
        expect(isTabClear(strip(), rectangle(100, 200))).toBe(true);
    });

    it('accounts for the end fade', () => {
        const tab = rectangle(300, 390);

        expect(isTabClear(strip({ 'data-overflow-end': 'true' }), tab)).toBe(false);
        expect(isTabClear(strip({ 'data-overflow-end': 'false' }), tab)).toBe(true);
    });

    it('accounts for the start fade', () => {
        expect(isTabClear(
            strip({ 'data-overflow-start': 'true' }),
            rectangle(10, 100),
        )).toBe(false);
    });

    it.each([
        [-20, 80],
        [350, 420],
    ])('rejects a tab outside the strip from %i to %i', (left, right) => {
        expect(isTabClear(strip(), rectangle(left, right))).toBe(false);
    });

    it('rejects a missing tab', () => {
        expect(isTabClear(strip(), null)).toBe(false);
    });
});

describe('tabKeyTarget', () => {
    it.each([
        ['ArrowRight', 4, 0],
        ['ArrowLeft', 0, 4],
        ['ArrowDown', 4, 0],
        ['ArrowUp', 0, 4],
        ['Home', 3, 0],
        ['End', 1, 4],
        ['Enter', 2, null],
    ])('maps %s from index %i to %s', (key, index, expected) => {
        expect(tabKeyTarget(key, index, 5)).toBe(expected);
    });

    it('rejects every key when there are no tabs', () => {
        expect(tabKeyTarget('ArrowRight', 0, 0)).toBe(null);
        expect(tabKeyTarget('Enter', 0, 0)).toBe(null);
    });
});
