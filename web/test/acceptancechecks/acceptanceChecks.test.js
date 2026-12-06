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

import { dollarWithin, normalizeColor, parseUsd } from '../e2e/acceptanceChecks.mjs';

describe('parseUsd', () => {
    it.each([
        ['0.5 BTC $48,250.10', 48250.1],
        ['$0.0042', 0.0042],
        ['$1,234,567.89', 1234567.89],
        ['No trades yet', null],
    ])('parses %s', (text, expected) => {
        expect(parseUsd(text)).toBe(expected);
    });
});

describe('dollarWithin', () => {
    it('passes when the shown value is 1.9% off', () => {
        expect(dollarWithin('$101.90', 1, 100)).toEqual({ ok: true, shown: 101.9, expected: 100 });
    });

    it('fails when the shown value is 2.1% off', () => {
        expect(dollarWithin('$102.10', 1, 100)).toEqual({ ok: false, shown: 102.1, expected: 100 });
    });

    it('fails when the text has no dollar figure', () => {
        expect(dollarWithin('No trades yet', 1, 100)).toEqual({ ok: false, shown: null, expected: 100 });
    });

    it('passes a zero shown value at a zero price', () => {
        expect(dollarWithin('$0.00', 5, 0)).toEqual({ ok: true, shown: 0, expected: 0 });
    });

    it('fails a nonzero shown value at a zero price', () => {
        expect(dollarWithin('$5.00', 5, 0)).toEqual({ ok: false, shown: 5, expected: 0 });
    });
});

describe('normalizeColor', () => {
    it.each([
        [' #F4F1FF', '#f4f1ff'],
        ['rgb(244, 241, 255)', '#f4f1ff'],
        ['#fff', '#ffffff'],
        ['url(x)', null],
    ])('normalizes %s', (value, expected) => {
        expect(normalizeColor(value)).toBe(expected);
    });
});
