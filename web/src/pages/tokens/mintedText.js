// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export function mintedText(supply, max_supply) {
    if (max_supply === null || max_supply === undefined || max_supply === '' || Number(max_supply) === 0) {
        return 'No max';
    }

    const numericSupply = Number(supply || 0);
    const numericMaxSupply = Number(max_supply);
    const pct = numericSupply * 100 / numericMaxSupply;

    if (numericSupply === numericMaxSupply) return '100% of max';
    if (pct >= 1) return `${Math.floor(pct + 1e-9)}% of max`;
    if (pct >= 0.01) return `${(Math.floor(pct * 100 + 1e-9) / 100).toFixed(2)}% of max`;
    if (pct > 0) return 'under 0.01% of max';
    return '0% of max';
}
