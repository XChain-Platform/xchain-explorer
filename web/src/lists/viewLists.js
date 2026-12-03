// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export const VIEW_LISTS = Object.freeze({
    token: new Set([
        'history', 'mints', 'sends', 'issues', 'fees', 'orders', 'airdrops',
        'callbacks', 'destroys', 'dispensers', 'dispenses', 'dividends', 'files',
        'order_matches', 'swaps', 'swap_matches', 'sleeps', 'links', 'subtokens',
    ]),
    address: new Set([
        'history', 'debits', 'credits', 'fees', 'executions', 'sends', 'escrows',
        'mints', 'issues', 'batches', 'dividends', 'dispensers', 'orders',
        'destroys', 'dispenses', 'messages', 'airdrops', 'broadcasts', 'links',
        'lists', 'order_matches', 'sleeps', 'swaps', 'contracts', 'callbacks',
        'sweeps', 'files', 'addresses',
    ]),
})

export function hasViewColumn(subject, list) {
    return Object.hasOwn(VIEW_LISTS, subject) && VIEW_LISTS[subject].has(list)
}
