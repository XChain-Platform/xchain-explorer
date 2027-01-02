// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { CHAINS } from '../api/networks.js';

/** Marks a row with the coin it was read from, and keeps the chain the row itself names. */
export function onChain(row, coin) {
    if (row.own_coin !== undefined || !CHAINS.includes(row.coin)) return { ...row, coin };
    return { ...row, own_coin: row.coin, coin };
}
