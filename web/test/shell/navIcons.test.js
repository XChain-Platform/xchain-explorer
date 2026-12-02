// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    Activity, ChartCandlestick, Code, Coins, Database, House, Info, ShieldCheck,
} from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { NAV_ICONS, navIcon } from '../../src/shell/navIcons.js';

const EXPECTED_ICONS = {
    Home: House,
    Tokens: Coins,
    Actions: Activity,
    Markets: ChartCandlestick,
    Validators: ShieldCheck,
    Data: Database,
    API: Code,
    About: Info,
};

describe('navIcon', () => {
    it('maps every navigation label to its shared icon component', () => {
        expect(NAV_ICONS).toEqual(EXPECTED_ICONS);
        Object.entries(EXPECTED_ICONS).forEach(([label, icon]) => {
            expect(navIcon(label)).toBe(icon);
        });
    });

    it('returns null for an unknown label', () => {
        expect(navIcon('Unknown')).toBeNull();
        expect(navIcon('toString')).toBeNull();
    });
});
