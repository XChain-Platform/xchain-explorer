// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export const SEARCH_TYPES = Object.freeze({
    addresses: 'address',
    broadcasts: 'broadcast',
    contracts: 'contract',
    tokens: 'token',
    transactions: 'transaction',
});

export function typedSearchReads(results) {
    const reads = [];

    for (const result of results) {
        if (!result.ok || !result.data?.totals) continue;

        for (const [key, type] of Object.entries(SEARCH_TYPES)) {
            const total = Number(result.data.totals[key]);
            if (Number.isFinite(total) && total > 0) {
                reads.push({ coin: result.coin, type });
            }
        }
    }

    return reads;
}

export function searchMatches(reads) {
    const matches = [];

    for (const read of reads) {
        if (!read.ok || !Array.isArray(read.data?.data)) continue;

        for (const row of read.data.data) {
            matches.push({ coin: read.coin, type: read.type, row });
        }
    }

    return matches;
}

export function singleMatch(matches) {
    return matches.length === 1 ? matches[0] : null;
}
