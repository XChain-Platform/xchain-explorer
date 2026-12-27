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

import { ago, amt, date, int, short } from '../../src/parts/format.js';

const DASH = '–';

describe('amt', () => {
    it.each([null, ''])('returns a dash for %j', (value) => {
        expect(amt(value)).toBe(DASH);
    });

    it('groups the integer and trims trailing fractional zeros', () => {
        expect(amt('1234567.10000000')).toBe('1,234,567.1');
    });

    it('cuts the fraction without converting to a number', () => {
        expect(amt('0.123456789')).toBe('0.12345678');
    });

    it('leaves whole values whole', () => {
        expect(amt('5')).toBe('5');
    });

    it('expands numeric exponent notation before formatting', () => {
        expect(amt(1e-8)).toBe('0.00000001');
        expect(amt(2.2857e-13, 16)).toBe('0.0000000000002285');
        expect(amt(1e21)).toBe('1,000,000,000,000,000,000,000');
    });
});

describe('int', () => {
    it('returns a dash for null', () => {
        expect(int(null)).toBe(DASH);
    });

    it('preserves an empty string', () => {
        expect(int('')).toBe('');
    });

    it('groups digits', () => {
        expect(int(124161)).toBe('124,161');
    });
});

describe('short', () => {
    it.each([null, ''])('returns an empty string for %j', (value) => {
        expect(short(value)).toBe('');
    });

    it('shortens a 64-character hash around a horizontal ellipsis', () => {
        const hash = '0123456789abcdef'.repeat(4);
        expect(short(hash)).toBe('012345…cdef');
    });

    it('leaves a 10-character value whole', () => {
        expect(short('0123456789')).toBe('0123456789');
    });
});

describe('ago', () => {
    const now = 1_800_000_000;

    it.each([null, '', 0, 'x'])('returns a dash for %j', (value) => {
        expect(ago(value, now)).toBe(DASH);
    });

    it.each([
        [59, 'just now'],
        [60, '60s ago'],
        [89, '89s ago'],
        [90, '2 min ago'],
        [5399, '90 min ago'],
        [5400, '2 h ago'],
        [129600, '2 days ago'],
    ])('formats an age of %i seconds', (seconds, expected) => {
        expect(ago(now - seconds, now)).toBe(expected);
    });
});

describe('date', () => {
    it.each([null, '', 0, 'abc', '2025-10-23'])('returns a dash for %j', (value) => {
        expect(date(value)).toBe(DASH);
    });

    it('formats a timestamp in UTC', () => {
        expect(date(1764547200)).toBe('2025-12-01 00:00 UTC');
        expect(date(1795834344)).toBe('2026-11-28 02:52 UTC');
    });
});
