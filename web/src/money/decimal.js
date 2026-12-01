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

export function multiplyDecimals(left, right) {
    const parts = [left, right].map((value) => {
        const text = String(value == null ? '0' : value);
        const match = text.match(/^(\-?)(\d+)(?:\.(\d+))?$/);
        if (!match) return { value: 0n, scale: 0 };
        return {
            value: BigInt(`${match[1]}${match[2]}${match[3] || ''}`),
            scale: (match[3] || '').length,
        };
    });
    const product = parts[0].value * parts[1].value;
    const scale = parts[0].scale + parts[1].scale;
    const negative = product < 0n;
    let digits = (negative ? -product : product).toString().padStart(scale + 1, '0');
    if (scale) digits = `${digits.slice(0, -scale)}.${digits.slice(-scale)}`.replace(/\.?0+$/, '');
    return `${negative ? '-' : ''}${digits}`;
}
