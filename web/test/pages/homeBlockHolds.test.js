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
import { blockHoldsPhrase } from '../../src/pages/home/blockHolds.js';

describe('block holds phrase', () => {
    it('summarizes actions by count', () => {
        expect(blockHoldsPhrase({ sends: 50, issues: 1 })).toBe('50 sends · 1 issue');
    });

    it.each([
        {},
        null,
        [],
        { sends: 0, mints: 'x' },
    ])('uses the quiet-block phrase for %j', (actions) => {
        expect(blockHoldsPhrase(actions)).toBe('No XChain actions');
    });

    it('accepts numeric strings and formats large counts', () => {
        expect(blockHoldsPhrase({ sends: '2' })).toBe('2 sends');
        expect(blockHoldsPhrase({ sends: 1250 })).toBe('1,250 sends');
    });

    it('orders equal counts by action key', () => {
        expect(blockHoldsPhrase({ sends: 1, issues: 1 })).toBe('1 issue · 1 send');
    });

    it('singularizes the last word of known and fallback labels', () => {
        expect(blockHoldsPhrase({ order_matches: 1 })).toBe('1 order match');
        expect(blockHoldsPhrase({ dispenses: 1 })).toBe('1 dispense');
        expect(blockHoldsPhrase({ batches: 1 })).toBe('1 batch');
        expect(blockHoldsPhrase({ votes: 2 })).toBe('2 ballots');
        expect(blockHoldsPhrase({ file_parts: 1 })).toBe('1 file part');
        expect(blockHoldsPhrase({ file_parts: 3 })).toBe('3 file parts');
    });

    it('limits the summary to three action types', () => {
        expect(blockHoldsPhrase({
            sends: 5,
            issues: 4,
            mints: 3,
            destroys: 2,
            files: 1,
        })).toBe('5 sends · 4 issues · 3 mints · 2 more');
    });
});
