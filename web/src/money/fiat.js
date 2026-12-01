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

export function fiat(amount, priceUsd) {
    if (amount == null || amount === '' || priceUsd == null || priceUsd === '') return '';
    const usd = Number(priceUsd);
    if (!Number.isFinite(usd)) return '';
    const value = Number(amount) * usd;
    const text = value === 0
        ? '0.00'
        : value < 0.01
            ? value.toPrecision(2)
            : value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `$${text}`;
}
