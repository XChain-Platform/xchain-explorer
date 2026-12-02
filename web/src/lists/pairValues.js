// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { amt } from '../parts/format.js';

const nonEmptyString = (value) => typeof value === 'string' && value !== '';

export function amountWithToken(row, amountKey, tickKey, fallbackKey) {
    const amount = row[amountKey];
    if (amount == null || amount === '') return null;

    const token = nonEmptyString(row[tickKey])
        ? row[tickKey]
        : fallbackKey && nonEmptyString(row[fallbackKey]) ? row[fallbackKey] : null;
    return token ? `${amt(amount)} ${token}` : amt(amount);
}

export function actionRef(row, coinKey, indexKey) {
    const coin = row[coinKey];
    const index = row[indexKey];
    return nonEmptyString(coin) && index != null && index !== '' ? `${coin}:${index}` : null;
}
