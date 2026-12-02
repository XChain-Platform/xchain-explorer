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

import { beforeEach, describe, expect, it } from 'vitest';
import { ago } from '../../src/parts/format.js';
import { setPreference } from '../../src/shell/preferences.js';

describe('time preference', () => {
    const timestamp = 1_796_172_120;

    beforeEach(() => {
        globalThis.localStorage.clear();
    });

    it('keeps relative time for the relative preference', () => {
        setPreference('time', 'relative');

        expect(ago(timestamp, timestamp + 600)).toBe('10 min ago');
    });

    it('uses local date and time for the local preference', () => {
        setPreference('time', 'local');

        expect(ago(timestamp)).toBe('2026-12-01 18:42');
    });

    it('uses UTC date and time for the UTC preference', () => {
        setPreference('time', 'utc');

        expect(ago(timestamp)).toBe('2026-12-02 00:42 UTC');
    });
});
