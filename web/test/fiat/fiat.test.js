/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { describe, expect, it } from 'vitest';

import { multiplyDecimals } from '../../src/money/decimal.js';
import { fiat } from '../../src/money/fiat.js';

describe('fiat', () => {
    it('formats grouped dollars with two decimals', () => {
        expect(fiat('1', '59933.00')).toBe('$59,933.00');
    });

    it('formats zero with two decimals', () => {
        expect(fiat('0', '59933.00')).toBe('$0.00');
    });

    it('uses two significant digits below one cent', () => {
        expect(fiat('0.00000001', '59933.00')).toBe('$0.00060');
    });

    it.each([undefined, '', 'abc'])('returns no text for invalid price %s', (price) => {
        expect(fiat('1', price)).toBe('');
    });

    it('returns no text for a null amount', () => {
        expect(fiat(null, '59933.00')).toBe('');
    });
});

describe('multiplyDecimals', () => {
    it('multiplies decimal strings exactly', () => {
        expect(multiplyDecimals('2', '0.5')).toBe('1');
    });

    it('counts non-numeric input as zero', () => {
        expect(multiplyDecimals('abc', '12.5')).toBe('0');
    });

    it('keeps a negative product sign', () => {
        expect(multiplyDecimals('-2.5', '4')).toBe('-10');
    });

    it('multiplies a 30-digit supply by an 8-decimal price exactly', () => {
        expect(multiplyDecimals('123456789012345678901234567890', '0.12345678'))
            .toBe('15241577640603577764060357776.3907942');
    });
});

describe('fiat for a holding', () => {
    const holding = (amount, price, currency = 'USD') => fiat(amount, price, currency, { holding: true });

    it.each([
        ['0', '$0.00'],
        ['0.0000000000001', '<$0.01'],
        ['0.0099', '<$0.01'],
        ['0.00999', '<$0.01'],
        ['0.009999999999', '<$0.01'],
        ['0.01', '$0.01'],
        ['1234.5', '$1,234.50'],
        ['12345678.9', '$12,345,678.90'],
    ])('formats %s as %s', (amount, text) => {
        expect(holding(amount, '1')).toBe(text);
    });

    it('reads a product of exactly one cent as one cent', () => {
        expect(holding('100', '0.0001')).toBe('$0.01');
    });

    it('takes a number price written with an exponent', () => {
        expect(holding('1', 1e-13)).toBe('<$0.01');
    });

    it('follows the same rule in another currency', () => {
        expect(holding('0.0099', '1', 'EUR')).toBe('<€0.01');
        expect(holding('1234.5', '1', 'EUR')).toBe('€1,234.50');
    });
});

describe('fiat for a unit price', () => {
    it.each([
        ['0', '$0.00'],
        ['0.0000000000001', '$0.00000000000010'],
        ['0.0000012', '$0.0000012'],
        ['0.0099', '$0.0099'],
        ['0.00999', '$0.010'],
        ['0.01', '$0.01'],
        ['1234.5', '$1,234.50'],
        ['12345678.9', '$12,345,678.90'],
    ])('formats %s as %s', (price, text) => {
        expect(fiat('1', price)).toBe(text);
    });

    it('keeps another currency in plain decimals', () => {
        expect(fiat('1', '0.0000000000001', 'EUR')).toBe('€0.00000000000010');
    });
});

describe('fiat for negative and unusable values', () => {
    it.each([
        ['-0.5', '61234', '-$30,617.00', '-$30,617.00'],
        ['-1', '0.01', '-$0.01', '-$0.01'],
        ['-1', '0.0012', '-<$0.01', '-$0.0012'],
        ['-1', '0.0000000000001', '-<$0.01', '-$0.00000000000010'],
        ['-0', '61234', '$0.00', '$0.00'],
        ['0', '-5', '$0.00', '$0.00'],
    ])('formats %s at %s with the sign in front', (amount, price, held, unit) => {
        expect(fiat(amount, price, 'USD', { holding: true })).toBe(held);
        expect(fiat(amount, price)).toBe(unit);
    });

    it.each([
        ['abc', '1'],
        [Number.NaN, '1'],
        [Infinity, '1'],
        ['-Infinity', '1'],
        ['1e308', '1e308'],
    ])('shows no text for amount %s at %s', (amount, price) => {
        expect(fiat(amount, price)).toBe('');
        expect(fiat(amount, price, 'USD', { holding: true })).toBe('');
    });
});
