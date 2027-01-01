// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { decimalParts } from '../../dispenser/dispenser.js';
import { decimalString } from './planPayment.js';

function sum(left, right) {
    const scale = Math.max(left.scale, right.scale);
    return {
        integer: left.integer * (10n ** BigInt(scale - left.scale))
            + right.integer * (10n ** BigInt(scale - right.scale)),
        scale,
    };
}

/** Writes a plain decimal with a comma between thousands and every one of its decimals. */
export function grouped(value) {
    const [whole, fraction] = String(value).split('.');
    const thousands = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return fraction ? `${thousands}.${fraction}` : thousands;
}

/** Adds up what every line of a plan gives: one entry for each token, and one for each ownership. */
export function sumsOf(lines) {
    const sums = new Map();
    for (const { tick, gets, ownership } of lines) {
        const key = `${ownership ? 'ownership' : 'amount'} ${tick}`;
        if (ownership) {
            sums.set(key, { key, tick, text: `${gets} ${tick}` });
            continue;
        }
        const amount = decimalParts(gets);
        const total = sums.has(key) ? sum(sums.get(key).total, amount) : amount;
        sums.set(key, { key, tick, total, text: `${grouped(decimalString(total.integer, total.scale))} ${tick}` });
    }
    return [...sums.values()];
}
