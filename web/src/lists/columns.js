// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const columns = (...labels) => Object.freeze(
    labels.map((label) => Object.freeze({ label })),
)

const TOKEN_HISTORY = columns('Block', 'Time', 'Action', 'Details')

export const TOKEN_COLUMNS = Object.freeze({
    history: TOKEN_HISTORY,
    holders: columns('Address', 'Amount', 'Percentage', 'Estimated Value'),
    mints: columns('Block', 'Time', 'Source', 'Token', 'Amount'),
    sends: columns('Block', 'Time', 'Source', 'Token', 'Amount', 'Destination'),
    issues: columns('Block', 'Time', 'Source', 'Token', 'Max Supply', 'Max Mint', 'Locks'),
    orders: columns('Block', 'Time', 'Source', 'Give Token', 'Give Amount', 'Get Token', 'Get Amount'),
    markets: columns('Market', 'Last Price', 'Ask', 'Bid', '24h Volume', '24h Change'),
    airdrops: columns('Block', 'Time', 'Source', 'Token', 'Amount', 'Memo'),
    callbacks: columns('Block', 'Time', 'Source', 'Token', 'Callback Token', 'Quantity'),
    destroys: columns('Block', 'Time', 'Source', 'Token', 'Quantity'),
    dispensers: columns('Block', 'Time', 'Source', 'Dispensing', 'Cost'),
    dispenses: columns('Block', 'Time', 'Destination', 'Dispensed', 'Paid'),
    dividends: columns('Block', 'Time', 'Source', 'Token', 'Dividend Token', 'Amount Per Unit'),
    files: columns('Block', 'Time', 'Source', 'Name', 'Type', 'Title'),
    swaps: columns('Block', 'Time', 'Source', 'Give Token', 'Give Amount', 'Get Token', 'Get Amount'),
    sleeps: columns('Block', 'Time', 'Source', 'Type', 'Token', 'Resume Block'),
    subtokens: columns('Block', 'Time', 'Token', 'Total Supply', 'Max Supply', 'Max Mint', 'Locks'),
    fees: TOKEN_HISTORY,
    'bridge-transfers': TOKEN_HISTORY,
    order_matches: TOKEN_HISTORY,
    swap_matches: TOKEN_HISTORY,
    links: TOKEN_HISTORY,
    prices: TOKEN_HISTORY,
})

const ADDRESS_HISTORY = columns('Block', 'Time', 'Action', 'Details')

export const ADDRESS_COLUMNS = Object.freeze({
    balances: columns('Token', 'Amount', 'Percentage of Supply', 'Estimated Value'),
    history: ADDRESS_HISTORY,
    debits: columns('Block', 'Time', 'Address', 'Token', 'Amount', 'Action'),
    credits: columns('Block', 'Time', 'Address', 'Token', 'Amount', 'Action'),
    fees: columns('Block', 'Time', 'Source', 'Token', 'Amount', 'Method', 'Action'),
    sends: columns('Block', 'Time', 'Source', 'Token', 'Amount', 'Destination'),
    escrows: columns('Block', 'Time', 'Address', 'Token', 'Amount', 'Action'),
    mints: columns('Block', 'Time', 'Source', 'Token', 'Amount'),
    issues: columns('Block', 'Time', 'Source', 'Token', 'Max Supply', 'Max Mint', 'Locks'),
    batches: columns('Block', 'Time', 'Source'),
    dividends: columns('Block', 'Time', 'Source', 'Token', 'Dividend Token', 'Amount Per Unit'),
    dispensers: columns('Block', 'Time', 'Source', 'Dispensing', 'Cost'),
    orders: columns('Block', 'Time', 'Source', 'Give Token', 'Give Amount', 'Get Token', 'Get Amount'),
    destroys: columns('Block', 'Time', 'Source', 'Token', 'Quantity'),
    dispenses: columns('Block', 'Time', 'Destination', 'Dispensed', 'Paid'),
    messages: columns('Block', 'Time', 'Source', 'Destination', 'Plaintext Message', 'Encrypted Message'),
    airdrops: columns('Block', 'Time', 'Source', 'Token', 'Amount', 'Memo'),
    broadcasts: columns('Block', 'Time', 'Source', 'Message', 'Value', 'Fee'),
    links: columns('Block', 'Time', 'Source', 'Action 1', 'Action 2', 'Memo'),
    lists: columns('Block', 'Time', 'Source', 'Name', 'Description'),
    sleeps: columns('Block', 'Time', 'Source', 'Type', 'Token', 'Resume Block'),
    swaps: columns('Block', 'Time', 'Source', 'Give Token', 'Give Amount', 'Get Token', 'Get Amount'),
    callbacks: columns('Block', 'Time', 'Source', 'Token', 'Callback Token', 'Quantity'),
    sweeps: columns('Block', 'Time', 'Source', 'Destination', 'Balances', 'Ownerships', 'Escrows'),
    files: columns('Block', 'Time', 'Source', 'Name', 'Type', 'Title'),
    addresses: columns('Block', 'Time', 'Source', 'Fee Preference', 'Require Memo'),
    executions: ADDRESS_HISTORY,
    stakes: ADDRESS_HISTORY,
    delegations: ADDRESS_HISTORY,
    rewards: ADDRESS_HISTORY,
    order_matches: ADDRESS_HISTORY,
    votes: ADDRESS_HISTORY,
    contracts: ADDRESS_HISTORY,
})

export function columnsFor(subject, list) {
    const registry = subject === 'token'
        ? TOKEN_COLUMNS
        : subject === 'address'
            ? ADDRESS_COLUMNS
            : null

    return registry && Object.hasOwn(registry, list) ? registry[list] : null
}
