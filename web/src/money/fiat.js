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

import { compareDecimal, decimalIsPositive, multiplyDecimal } from '../parts/format.js';

const CENTS = Object.freeze({ minimumFractionDigits: 2, maximumFractionDigits: 2 });
const TWO_DIGITS = Object.freeze({ minimumSignificantDigits: 2, maximumSignificantDigits: 2 });

// Format in plain decimals, keeping two significant digits below one cent
function formatValue(value) {
    if (value === 0) return '0.00';
    return value.toLocaleString('en-US', value < 0.01 ? TWO_DIGITS : CENTS);
}

// Compare the exact product, so float noise never moves a value across one cent
function underOneCent(amount, unitPrice) {
    const exact = multiplyDecimal(amount, unitPrice);
    const size = exact?.replace(/^-/, '');
    return decimalIsPositive(size) && compareDecimal(size, '0.01') < 0;
}

function currencySymbol(currency) {
    try {
        return new Intl.NumberFormat('en-US', { style: 'currency', currency })
            .formatToParts(0)
            .find((part) => part.type === 'currency')?.value ?? currency;
    } catch {
        return currency;
    }
}

// Format a unit price, or with `holding` the worth of an amount
export function fiat(amount, unitPrice, currency = 'USD', { holding = false } = {}) {
    const price = unitPrice == null || unitPrice === '' ? NaN : Number(unitPrice);
    if (!Number.isFinite(price) || amount == null || amount === '') return '';
    const value = Number(amount) * price;
    if (!Number.isFinite(value)) return '';
    const sign = value < 0 ? '-' : '';
    const symbol = currencySymbol(currency);
    if (holding && underOneCent(amount, unitPrice)) return `${sign}<${symbol}0.01`;
    return `${sign}${symbol}${formatValue(Math.abs(value))}`;
}
