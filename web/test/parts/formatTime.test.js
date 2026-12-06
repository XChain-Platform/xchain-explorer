// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

process.env.TZ = 'America/Chicago';

import { describe, expect, it } from 'vitest';
import { formatTime, TIME_STYLES } from '../../src/parts/format.js';

describe('formatTime', () => {
    const timestamp = 1_764_636_120;

    it('exports the supported time styles as a frozen list', () => {
        expect(TIME_STYLES).toEqual(['relative', 'local', 'utc']);
        expect(Object.isFrozen(TIME_STYLES)).toBe(true);
    });

    it('formats UTC and local timestamps', () => {
        expect(formatTime(timestamp, 'utc')).toBe('2025-12-02 00:42 UTC');
        expect(formatTime(timestamp, 'local')).toBe('2025-12-01 18:42');
    });

    it('uses relative time for the relative and unknown styles', () => {
        expect(formatTime(timestamp, 'relative', timestamp + 600)).toBe('10 min ago');
        expect(formatTime(timestamp, 'unknown', timestamp + 600)).toBe('10 min ago');
    });

    it('uses the dash for missing timestamps in every style', () => {
        expect(formatTime(0, 'local')).toBe('–');
        expect(formatTime(null, 'utc')).toBe('–');
    });
});
