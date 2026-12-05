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

const DASH = '–';
const DECIMAL = /^(-?)(\d+)(?:\.(\d*))?$/;

function groupDigits(value) {
    return value.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function supplyText(value) {
    if (value == null || value === '') return DASH;

    const match = String(value).match(DECIMAL);
    if (!match) return DASH;

    const [, sign, integer, fraction = ''] = match;
    let cents = (BigInt(integer) * 100n) + BigInt(fraction.padEnd(2, '0').slice(0, 2));
    if ((fraction[2] || '0') >= '5') cents += 1n;

    const whole = groupDigits((cents / 100n).toString());
    const remainder = (cents % 100n).toString().padStart(2, '0');
    const prefix = sign && cents !== 0n ? sign : '';
    return remainder === '00' ? `${prefix}${whole}` : `${prefix}${whole}.${remainder}`;
}
