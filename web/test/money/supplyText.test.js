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

import { supplyText } from '../../src/money/supplyText.js';

describe('supplyText', () => {
    it.each([
        ['3043378.70696070', '3,043,378.71'],
        ['2526.00000000', '2,526'],
        ['0.005', '0.01'],
        ['0.004', '0'],
        ['9.995', '10'],
        ['999.995', '1,000'],
        ['12.5', '12.50'],
        ['7', '7'],
        ['123456789012345678.125', '123,456,789,012,345,678.13'],
    ])('formats %s as %s', (value, expected) => {
        expect(supplyText(value)).toBe(expected);
    });

    it('reads a number through its string representation', () => {
        expect(supplyText(12.5)).toBe('12.50');
    });

    it.each([null, ''])('returns a dash for missing value %s', (value) => {
        expect(supplyText(value)).toBe('–');
    });
});
