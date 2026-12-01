/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

const DECIMAL = /^(\-?)(\d+)(?:\.(\d+))?$/;

function decimalParts(input) {
    const match = String(input == null ? '0' : input).match(DECIMAL);
    if (!match) return { integer: 0n, scale: 0 };
    const fraction = match[3] || '';
    return {
        integer: BigInt(`${match[1]}${match[2]}${fraction}`),
        scale: fraction.length,
    };
}

export function multiplyDecimals(left, right) {
    const leftParts = decimalParts(left);
    const rightParts = decimalParts(right);
    const product = leftParts.integer * rightParts.integer;
    const scale = leftParts.scale + rightParts.scale;
    const negative = product < 0n;
    let digits = (negative ? -product : product).toString().padStart(scale + 1, '0');
    if (scale) digits = `${digits.slice(0, -scale)}.${digits.slice(-scale)}`.replace(/\.?0+$/, '');
    return `${negative ? '-' : ''}${digits}`;
}
