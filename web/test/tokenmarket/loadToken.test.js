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

import {
    hasTrades,
    marketFor,
    marketSide,
    padlock,
    tokenTitle,
} from '../../src/pages/token/loadToken.js';

describe('marketFor', () => {
    it('selects the latest matching market without changing input order', () => {
        const older = { tick1: 'VELVETDUCK', tick2: 'XCHAIN', last_updated: '12' };
        const ignored = { tick1: 'DOGE', tick2: 'XCHAIN', last_updated: '99' };
        const newer = { tick1: 'BTC', tick2: 'VELVETDUCK', last_updated: '13' };
        const rows = [older, ignored, newer];
        const originalOrder = [...rows];

        expect(marketFor(rows, 'VELVETDUCK')).toBe(newer);
        expect(rows).toEqual(originalOrder);
    });

    it('returns null for an empty or missing array', () => {
        expect(marketFor([], 'XCHAIN')).toBeNull();
        expect(marketFor(undefined, 'XCHAIN')).toBeNull();
    });

    it('keeps the first market when update times are tied', () => {
        const first = { tick1: 'XCHAIN', tick2: 'BTC', last_updated: '20' };
        const second = { tick1: 'DOGE', tick2: 'XCHAIN', last_updated: '20' };

        expect(marketFor([first, second], 'XCHAIN')).toBe(first);
    });
});

describe('marketSide', () => {
    it('identifies either market side and handles no market', () => {
        expect(marketSide({ tick1: 'XCHAIN', tick2: 'BTC' }, 'XCHAIN')).toBe('tick1');
        expect(marketSide({ tick1: 'BTC', tick2: 'XCHAIN' }, 'XCHAIN')).toBe('tick2');
        expect(marketSide(null, 'XCHAIN')).toBeNull();
    });
});

describe('hasTrades', () => {
    it.each([
        ['positive numeric string', '0.5', true],
        ['zero decimal string', '0.00000000', false],
        ['numeric zero', 0, false],
        ['null', null, false],
        ['empty string', '', false],
        ['non-numeric string', 'abc', false],
    ])('classifies %s', (_label, price, expected) => {
        expect(hasTrades(price)).toBe(expected);
    });
});

describe('padlock', () => {
    it('reports locked, unlocked, and missing lock data', () => {
        expect(padlock({ locks: { max_supply: true } })).toEqual({ locked: true, label: 'Locked' });
        expect(padlock({ locks: { max_supply: false } })).toEqual({ locked: false, label: 'Unlocked' });
        expect(padlock({})).toEqual({ locked: false, label: 'Unlocked' });
    });
});

describe('tokenTitle', () => {
    it('uses a trimmed TIS name with the tick as its subtitle', () => {
        expect(tokenTitle('Velvet Duck', 'VELVETDUCK')).toEqual({
            title: 'Velvet Duck',
            sub: 'VELVETDUCK',
        });
    });

    it.each([
        ['  ', 'XCHAIN'],
        [null, 'XCHAIN'],
        ['XCHAIN', 'XCHAIN'],
    ])('falls back to a title without a duplicate subtitle', (tisName, tick) => {
        expect(tokenTitle(tisName, tick)).toEqual({ title: 'XCHAIN', sub: null });
    });
});
