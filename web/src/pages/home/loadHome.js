/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

export const FEE_UNITS = Object.freeze({
    BTC: 'sats/vB',
    DOGE: 'koinu/byte',
    LTC: 'lits/byte',
});

export function newestAcross(chains, count = 8) {
    let order = 0;
    const rows = chains.flatMap(({ coin, rows: chainRows }) => {
        if (!Array.isArray(chainRows)) return [];

        return chainRows.map((row) => ({
            order: order++,
            row: { ...row, coin },
        }));
    });

    return rows
        .sort((a, b) => Number(b.row.timestamp) - Number(a.row.timestamp) || a.order - b.order)
        .slice(0, count)
        .map(({ row }) => row);
}

export function sumTotals(values) {
    return values.reduce((sum, value) => {
        const number = Number(value);
        return Number.isFinite(number) ? sum + number : sum;
    }, 0);
}

export function feeUnit(base) {
    return Object.hasOwn(FEE_UNITS, base) ? FEE_UNITS[base] : 'base units';
}
