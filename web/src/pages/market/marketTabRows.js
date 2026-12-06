// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

function decimalParts(value) {
    const match = /^([+-]?)(\d+)(?:\.(\d*))?$/.exec(value);
    if (!match) throw new TypeError('Expected a decimal string');

    const [, sign, whole, fraction = ''] = match;
    return {
        integer: BigInt(`${sign}${whole}${fraction}`),
        scale: fraction.length,
    };
}

function decimalProduct(left, right) {
    const leftParts = decimalParts(left);
    const rightParts = decimalParts(right);
    const product = leftParts.integer * rightParts.integer;
    const scale = leftParts.scale + rightParts.scale;

    if (scale === 0) return product.toString();

    const negative = product < 0n;
    const digits = (negative ? -product : product).toString().padStart(scale + 1, '0');
    const result = `${negative ? '-' : ''}${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
    return result.replace(/\.?0+$/, '');
}

export function tradeRows(rows) {
    return rows.map(row => ({
        ...row,
        side: row.type === 'buy' ? 'Buy' : row.type === 'sell' ? 'Sell' : row.type,
        total: row.price == null || row.amount == null
            ? null
            : decimalProduct(row.price, row.amount),
    }));
}

export function pairCrossChainMatches(rows, tick1, tick2) {
    return rows.filter(row => (
        (row.a_tick === tick1 && row.b_tick === tick2)
        || (row.a_tick === tick2 && row.b_tick === tick1)
    ));
}
