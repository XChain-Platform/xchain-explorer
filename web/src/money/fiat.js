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

function formatValue(value) {
    return value === 0
        ? '0.00'
        : value < 0.01
            ? value.toPrecision(2)
            : value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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

export function fiat(amount, unitPrice, currency = 'USD') {
    const price = unitPrice == null || unitPrice === '' ? NaN : Number(unitPrice);
    if (!Number.isFinite(price) || amount == null || amount === '') return '';
    return `${currencySymbol(currency)}${formatValue(Number(amount) * price)}`;
}
