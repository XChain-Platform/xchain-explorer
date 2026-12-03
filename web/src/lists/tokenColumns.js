// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Fragment, createElement } from 'react'
import { AddressText } from '@xchain-wallet/core/ui/AddressText.jsx'

import {
    actionCell,
    addressCell,
    amountCell,
    blockCell,
    detailsCell,
    locksCell,
    textCell,
    timeCell,
    tokenCell,
} from './cells.jsx'
import { baseOf, coinsOfChain, networkOf } from '../api/networks.js'
import { amt } from '../parts/format.js'

const DASH = '–'

function cells(...definitions) {
    return Object.freeze(definitions.map((definition, columnIndex) => Object.freeze({
        ...definition,
        render(row, rowIndex, context) {
            if (Array.isArray(row)) return row[columnIndex]
            return definition.render(row, rowIndex, context)
        },
    })))
}

function withoutKey(definition) {
    const { key, ...rest } = definition
    return rest
}

function listVariant(defaultDefinition, variants) {
    return {
        ...defaultDefinition,
        render(row, rowIndex, context = {}) {
            return (variants[context.list] ?? defaultDefinition).render(row, rowIndex, context)
        },
    }
}

function positiveNumber(value) {
    const number = Number(value)
    return Number.isFinite(number) && number > 0 ? number : null
}

function holderPercentage(row, rowIndex, context = {}) {
    const supply = positiveNumber(context.meta?.supply)
    const amount = Number(row.amount)
    return supply !== null && Number.isFinite(amount)
        ? `${amt(amount / supply * 100, 2)}%`
        : DASH
}

function holderValue(row, rowIndex, context = {}) {
    const price = positiveNumber(context.meta?.coin_price)
    const amount = Number(row.amount)
    return price !== null && Number.isFinite(amount)
        ? `${amt(amount * price)} ${baseOf(context.coin)}`
        : DASH
}

function bridgeAddress(value, chain, context) {
    const coin = coinsOfChain(networkOf(context.coin), chain)[0]
    return createElement(
        'a',
        { href: `/${encodeURIComponent(coin)}/address/${encodeURIComponent(value)}`, title: value },
        createElement(AddressText, { address: value }),
    )
}

const BRIDGE_BLOCK = blockCell('Block', 'snapshot_block')
const BRIDGE_TIME = timeCell('Time', 'effective_time')
const BRIDGE_ACTION = {
    label: 'Action',
    key: 'status',
    render(row) {
        const status = row.status
        return status ? `${status.charAt(0).toUpperCase()}${status.slice(1)}` : DASH
    },
}
const BRIDGE_DETAILS = {
    label: 'Details',
    wrap: true,
    render(row, rowIndex, context = {}) {
        return createElement(
            Fragment,
            null,
            amt(row.amount),
            ' ',
            createElement(
                'a',
                { href: `/${encodeURIComponent(context.coin)}/token/${encodeURIComponent(row.tick)}` },
                row.tick,
            ),
            ' from ',
            row.src_chain,
            ' ',
            bridgeAddress(row.src_address, row.src_chain, context),
            ' to ',
            row.dest_chain,
            ' ',
            bridgeAddress(row.dest_address, row.dest_chain, context),
        )
    },
}

const TOKEN_HISTORY = cells(
    listVariant(blockCell('Block'), { 'bridge-transfers': BRIDGE_BLOCK }),
    listVariant(timeCell('Time'), { 'bridge-transfers': BRIDGE_TIME }),
    listVariant(actionCell('Action'), { 'bridge-transfers': BRIDGE_ACTION }),
    withoutKey(listVariant(detailsCell('Details'), { 'bridge-transfers': BRIDGE_DETAILS })),
)

export const TOKEN_COLUMNS = Object.freeze({
    history: TOKEN_HISTORY,
    holders: cells(
        addressCell('Address', 'address'),
        amountCell('Amount', 'amount'),
        { label: 'Percentage', render: holderPercentage },
        { label: 'Estimated Value', render: holderValue },
    ),
    mints: cells(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Token', 'tick'),
        amountCell('Amount', 'amount'),
    ),
    sends: cells(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Token', 'tick'),
        amountCell('Amount', 'amount'),
        addressCell('Destination', 'destination'),
    ),
    issues: cells(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Token', 'tick'),
        amountCell('Max Supply', 'max_supply'),
        amountCell('Max Mint', 'max_mint'),
        { ...locksCell('Locks'), key: 'lock_max_supply' },
    ),
    orders: cells(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Give Token', 'give_tick', 'give_coin'),
        amountCell('Give Amount', 'give_amount'),
        tokenCell('Get Token', 'get_tick', 'get_coin'),
        amountCell('Get Amount', 'get_amount'),
    ),
    markets: cells(
        textCell('Market', 'tick1'),
        textCell('Last Price', 'tick1_price'),
        textCell('Ask', 'tick1_ask'),
        textCell('Bid', 'tick1_bid'),
        textCell('24h Volume', 'tick2_24hr_volume'),
        textCell('24h Change', 'tick1_24hr_change'),
    ),
    airdrops: cells(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Token', 'tick'),
        amountCell('Amount', 'amount'),
        textCell('Memo', 'memo'),
    ),
    callbacks: cells(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Token', 'tick'),
        tokenCell('Callback Token', 'callback_tick'),
        amountCell('Quantity', 'callback_amount'),
    ),
    destroys: cells(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Token', 'tick'),
        amountCell('Quantity', 'amount'),
    ),
    dispensers: cells(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        amountCell('Dispensing', 'give_amount'),
        amountCell('Cost', 'get_amount'),
    ),
    dispenses: cells(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Destination', 'destination'),
        amountCell('Dispensed', 'give_amount'),
        amountCell('Paid', 'get_amount'),
    ),
    dividends: cells(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Token', 'tick'),
        tokenCell('Dividend Token', 'dividend_tick'),
        amountCell('Amount Per Unit', 'amount'),
    ),
    files: cells(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        textCell('Name', 'name'),
        textCell('Type', 'type'),
        textCell('Title', 'title'),
    ),
    swaps: cells(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        tokenCell('Give Token', 'give_tick', 'give_coin'),
        amountCell('Give Amount', 'give_amount'),
        tokenCell('Get Token', 'get_tick', 'get_coin'),
        amountCell('Get Amount', 'get_amount'),
    ),
    sleeps: cells(
        blockCell('Block'),
        timeCell('Time'),
        addressCell('Source', 'source'),
        textCell('Type', 'type'),
        tokenCell('Token', 'tick'),
        textCell('Resume Block', 'resume_block'),
    ),
    subtokens: cells(
        blockCell('Block'),
        timeCell('Time'),
        tokenCell('Token', 'tick'),
        amountCell('Total Supply', 'supply'),
        amountCell('Max Supply', 'max_supply'),
        amountCell('Max Mint', 'max_mint'),
        { ...locksCell('Locks'), key: 'lock_max_supply' },
    ),
    fees: TOKEN_HISTORY,
    'bridge-transfers': TOKEN_HISTORY,
    order_matches: TOKEN_HISTORY,
    swap_matches: TOKEN_HISTORY,
    links: TOKEN_HISTORY,
    prices: TOKEN_HISTORY,
})
