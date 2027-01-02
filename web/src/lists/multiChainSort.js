// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { onChain } from './onChain.js';
import { CHAINS, baseOf } from '../api/networks.js';

export function mergeNewestBy(chains, field, count) {
    let order = 0;
    const rows = chains.flatMap(({ coin, rows: chainRows }) => {
        if (!Array.isArray(chainRows)) return [];

        const chain = CHAINS.indexOf(baseOf(coin));
        return chainRows.map((row) => ({
            chain: chain === -1 ? CHAINS.length : chain,
            order: order++,
            value: Number(row[field]),
            row: onChain(row, coin),
        }));
    });

    const merged = rows
        .sort((left, right) => {
            const leftValid = Number.isFinite(left.value);
            const rightValid = Number.isFinite(right.value);
            if (leftValid !== rightValid) return leftValid ? -1 : 1;
            if (leftValid && left.value !== right.value) return right.value - left.value;
            return left.chain - right.chain || left.order - right.order;
        })
        .map(({ row }) => row);

    return count === undefined ? merged : merged.slice(0, count);
}
