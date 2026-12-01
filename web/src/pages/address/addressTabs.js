// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const visible = Object.freeze([
    Object.freeze({ key: 'balances', label: 'Balances' }),
    Object.freeze({ key: 'history', label: 'History' }),
    Object.freeze({ key: 'debits', label: 'Debits' }),
    Object.freeze({ key: 'credits', label: 'Credits' }),
    Object.freeze({ key: 'fees', label: 'Fees' }),
    Object.freeze({ key: 'executions', label: 'Executions' }),
    Object.freeze({ key: 'sends', label: 'Sends' }),
    Object.freeze({ key: 'escrows', label: 'Escrows' })
]);

const more = Object.freeze([
    Object.freeze({ key: 'mints', label: 'Mints' }),
    Object.freeze({ key: 'issues', label: 'Issues' }),
    Object.freeze({ key: 'batches', label: 'Batches' }),
    Object.freeze({ key: 'dividends', label: 'Dividends' }),
    Object.freeze({ key: 'dispensers', label: 'Dispensers' }),
    Object.freeze({ key: 'orders', label: 'Orders' }),
    Object.freeze({ key: 'destroys', label: 'Destroys' }),
    Object.freeze({ key: 'dispenses', label: 'Dispenses' }),
    Object.freeze({ key: 'messages', label: 'Messages' }),
    Object.freeze({ key: 'airdrops', label: 'Airdrops' }),
    Object.freeze({ key: 'broadcasts', label: 'Broadcasts' }),
    Object.freeze({ key: 'links', label: 'Links' }),
    Object.freeze({ key: 'lists', label: 'Lists' }),
    Object.freeze({ key: 'stakes', label: 'Stakes' }),
    Object.freeze({ key: 'delegations', label: 'Delegations' }),
    Object.freeze({ key: 'rewards', label: 'Rewards' }),
    Object.freeze({ key: 'order_matches', label: 'Order matches' }),
    Object.freeze({ key: 'sleeps', label: 'Sleeps' }),
    Object.freeze({ key: 'swaps', label: 'Swaps' }),
    Object.freeze({ key: 'votes', label: 'Votes' }),
    Object.freeze({ key: 'contracts', label: 'Contracts' }),
    Object.freeze({ key: 'callbacks', label: 'Callbacks' }),
    Object.freeze({ key: 'sweeps', label: 'Sweeps' }),
    Object.freeze({ key: 'files', label: 'Files' }),
    Object.freeze({ key: 'addresses', label: 'Addresses' })
]);

export const ADDRESS_TABS = Object.freeze({ visible, more });

export function addressEndpoint(key) {
    const suffix = key
        .split('_')
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join('');

    return `address${suffix}`;
}
