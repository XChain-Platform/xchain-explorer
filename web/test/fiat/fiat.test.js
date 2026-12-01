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
