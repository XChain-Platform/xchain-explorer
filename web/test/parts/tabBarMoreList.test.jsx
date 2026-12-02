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

import { hiddenTabIds } from '../../src/parts/tabOverflow.js';

describe('TabBar More list', () => {
    it('does not include the last tab when the strip is scrolled to its end', () => {
        const tabs = [
            { id: 'overview', left: -80, width: 80 },
            { id: 'history', left: 0, width: 100 },
            { id: 'subtokens', left: 100, width: 140 },
        ];

        expect(hiddenTabIds({ viewportLeft: 0, width: 240, tabs })).toEqual(['overview']);
    });

    it('excludes the pinned More button width from the visible strip', () => {
        const tabs = [
            { id: 'overview', left: 0, width: 120 },
            { id: 'history', left: 120, width: 120 },
            { id: 'subtokens', left: 240, width: 60 },
        ];

        expect(hiddenTabIds({ viewportLeft: 0, width: 240, tabs })).toEqual(['subtokens']);
    });
});
