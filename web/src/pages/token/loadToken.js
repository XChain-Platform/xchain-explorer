// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export function marketFor(rows, tick) {
    if (!Array.isArray(rows)) return null;

    let selected = null;
    let selectedUpdated = 0;

    for (const row of rows) {
        if (row?.tick1 !== tick && row?.tick2 !== tick) continue;

        const updated = Number(row.last_updated ?? 0);
        if (selected === null || updated > selectedUpdated) {
            selected = row;
            selectedUpdated = updated;
        }
    }

    return selected;
}

export function marketSide(market, tick) {
    if (!market) return null;
    return market.tick1 === tick ? 'tick1' : 'tick2';
}

export function hasTrades(price) {
    const numericPrice = Number(price);
    return Number.isFinite(numericPrice) && numericPrice > 0;
}

export function padlock(token) {
    const locked = Boolean(token?.locks?.max_supply);
    return { locked, label: locked ? 'Locked' : 'Unlocked' };
}

export function tokenTitle(tisName, tick) {
    const trimmedName = typeof tisName === 'string' ? tisName.trim() : '';
    const title = trimmedName || tick;
    return { title, sub: title === tick ? null : tick };
}
