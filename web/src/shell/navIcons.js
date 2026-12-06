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

export const NAV_ICONS = Object.freeze({
    Home: House,
    Tokens: Coins,
    Actions: Activity,
    Markets: ChartCandlestick,
    Validators: ShieldCheck,
    Data: Database,
    API: Code,
    About: Info,
});

export function navIcon(label) {
    return Object.hasOwn(NAV_ICONS, label) ? NAV_ICONS[label] : null;
}
