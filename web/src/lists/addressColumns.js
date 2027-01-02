// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { createElement } from 'react'
import {
    actionCell,
    addressCell,
    amountCell,
    blockCell,
    detailsCell,
    dispenserCostCell,
    locksCell,
    sendDestinationCell,
    textCell,
    timeCell,
    tokenCell,
} from './cells.jsx'
import { AmountOf } from '../links/FieldLink.jsx'
import { fieldLink } from '../links/fieldLinks.js'

const columns = (...definitions) => Object.freeze(definitions.map(Object.freeze))

function amountTokenCell(label, amountKey, tokenKey, fallbackKey) {
    const cell = amountCell(label, amountKey)
    return {
        ...cell,
        render(row, index, { coin } = {}) {
            return createElement(AmountOf, {
                amount: cell.render(row), tickKey: tokenKey, coinKey: fallbackKey, record: row, coin,
            })
        },
    }
}

function pairCell(label, leftKey, rightKey) {
    const cell = textCell(label, leftKey)
    return {
        ...cell,
        render(row, index, { coin } = {}) {
            const left = cell.render(row)
            const right = row[rightKey]
            if (right === null || right === undefined || right === '') return left
            const text = `${left}:${right}`
            const link = fieldLink(rightKey, right, { coin, records: [row] })
            return link ? createElement('a', { href: link.href }, text) : text
        },
    }
}

function percentageCell() {
    const cell = amountCell('Percentage of Supply', 'supply')
    return {
        ...cell,
        render(row) {
            const amount = Number(row.amount)
            const supply = Number(row.supply)
            if (!Number.isFinite(amount) || !Number.isFinite(supply) || supply === 0) {
                return cell.render({ supply: null })
            }
            return `${(amount / supply * 100).toLocaleString('en-US', {
                maximumFractionDigits: 2,
            })}%`
        },
    }
}

function estimatedValueCell() {
    const cell = amountCell('Estimated Value', 'coin_price')
    return {
        ...cell,
        render(row) {
            const amount = Number(row.amount)
            const price = Number(row.coin_price)
            const value = amount * price
            return cell.render({ coin_price: Number.isFinite(value) ? value : null })
        },
    }
}

function escrowCell() {
    const cell = textCell('Escrows', 'orders')
    return {
        ...cell,
        render(row) {
            const values = [row.orders, row.swaps, row.dispensers]
                .filter((value) => value !== null && value !== undefined && value !== '')
            if (values.length === 0) return cell.render({ orders: null })
            return values.reduce((total, value) => total + BigInt(value), 0n).toString()
        },
    }
}

const ADDRESS_HISTORY = columns(
    blockCell('Block'),
    timeCell('Time'),
    actionCell('Action'),
    { ...detailsCell('Details'), key: 'action_index' },
)

export const ADDRESS_COLUMNS = Object.freeze({
    balances: columns(
        tokenCell('Token', 'tick'),
        amountCell('Amount', 'amount'),
        percentageCell(),
        estimatedValueCell(),
    ),
    history: ADDRESS_HISTORY,
    debits: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Address', 'address'),
        tokenCell('Token', 'tick'),
        amountCell('Amount', 'amount'),
        actionCell('Action'),
    ),
    credits: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Address', 'address'),
        tokenCell('Token', 'tick'),
        amountCell('Amount', 'amount'),
        actionCell('Action'),
    ),
    fees: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Token', 'tick'),
        amountCell('Amount', 'amount'),
        textCell('Method', 'method'),
        actionCell('Action'),
    ),
    sends: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Token', 'tick'),
        amountCell('Amount', 'amount'),
        sendDestinationCell(),
    ),
    escrows: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Address', 'address'),
        tokenCell('Token', 'tick'),
        amountCell('Amount', 'amount'),
        actionCell('Action'),
    ),
    mints: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Token', 'tick'),
        amountCell('Amount', 'amount'),
    ),
    issues: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Token', 'tick'),
        amountCell('Max Supply', 'max_supply'),
        amountCell('Max Mint', 'max_mint'),
        { ...locksCell('Locks'), key: 'lock_max_supply' },
    ),
    batches: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
    ),
    dividends: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Token', 'tick'),
        tokenCell('Dividend Token', 'dividend_tick'),
        amountCell('Amount Per Unit', 'amount'),
    ),
    dispensers: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        amountTokenCell('Dispensing', 'give_amount', 'give_tick', 'give_coin'),
        dispenserCostCell(amountTokenCell('Cost', 'get_amount', 'get_tick', 'get_coin')),
    ),
    orders: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Give Token', 'give_tick', 'give_coin'),
        amountCell('Give Amount', 'give_amount'),
        tokenCell('Get Token', 'get_tick', 'get_coin'),
        amountCell('Get Amount', 'get_amount'),
    ),
    destroys: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Token', 'tick'),
        amountCell('Quantity', 'amount'),
    ),
    dispenses: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Destination', 'destination'),
        amountTokenCell('Dispensed', 'give_amount', 'give_tick', 'give_coin'),
        amountTokenCell('Paid', 'get_amount', 'get_tick', 'get_coin'),
    ),
    messages: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        addressCell('Destination', 'destination'),
        textCell('Plaintext Message', 'plaintext_message'),
        textCell('Encrypted Message', 'encrypted_message'),
    ),
    airdrops: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Token', 'tick'),
        amountCell('Amount', 'amount'),
        textCell('Memo', 'memo'),
    ),
    broadcasts: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        textCell('Message', 'message'),
        textCell('Value', 'value'),
        textCell('Fee', 'fee'),
    ),
    links: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        pairCell('Action 1', 'coin1', 'coin1_action_index'),
        pairCell('Action 2', 'coin2', 'coin2_action_index'),
        textCell('Memo', 'memo'),
    ),
    lists: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        textCell('Name', 'name'),
        textCell('Description', 'description'),
    ),
    sleeps: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        textCell('Type', 'type'),
        tokenCell('Token', 'tick'),
        blockCell('Resume Block', 'resume_block'),
    ),
    swaps: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Give Token', 'give_tick', 'give_coin'),
        amountCell('Give Amount', 'give_amount'),
        tokenCell('Get Token', 'get_tick', 'get_coin'),
        amountCell('Get Amount', 'get_amount'),
    ),
    callbacks: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Token', 'tick'),
        tokenCell('Callback Token', 'callback_tick'),
        amountCell('Quantity', 'callback_amount'),
    ),
    sweeps: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        addressCell('Destination', 'destination'),
        textCell('Balances', 'balances'),
        textCell('Ownerships', 'ownerships'),
        escrowCell(),
    ),
    files: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        textCell('Name', 'name'),
        textCell('Type', 'type'),
        textCell('Title', 'title'),
    ),
    addresses: columns(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        textCell('Fee Preference', 'fee_preference'),
        textCell('Require Memo', 'require_memo'),
    ),
    executions: ADDRESS_HISTORY,
    stakes: ADDRESS_HISTORY,
    delegations: ADDRESS_HISTORY,
    rewards: ADDRESS_HISTORY,
    order_matches: ADDRESS_HISTORY,
    votes: ADDRESS_HISTORY,
    contracts: ADDRESS_HISTORY,
})
