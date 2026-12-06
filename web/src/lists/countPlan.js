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
 *********************************************************************/

export const TOKEN_COUNT_SKIP = Object.freeze({
    load: Object.freeze(['overview', 'details']),
    more: Object.freeze(['markets']),
});

export const ADDRESS_COUNT_SKIP = Object.freeze({
    load: Object.freeze(['balances']),
    more: Object.freeze([]),
});

export function countKeys(tabs, skip = []) {
    return tabs
        .map(({ key }) => key)
        .filter((key) => !skip.includes(key));
}

export function tabCountState(counts, key) {
    const count = Object.hasOwn(counts, key) ? counts[key] : null;

    return { count, dimmed: count === 0 };
}
