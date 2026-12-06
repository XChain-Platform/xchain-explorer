// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { ADDRESS_COLUMNS, TOKEN_COLUMNS, columnsFor } from '../../src/lists/columns.js'

const EXPLORER_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const TOKEN_HTML = readFileSync(join(EXPLORER_ROOT, 'src/content/html/token.html'), 'utf8')
const ADDRESS_HTML = readFileSync(join(EXPLORER_ROOT, 'src/content/html/address.html'), 'utf8')

const TOKEN_TABLES = {
    history: 'history',
    holders: 'holder',
    mints: 'mint',
    sends: 'send',
    issues: 'issue',
    orders: 'order',
    markets: 'market',
    airdrops: 'airdrop',
    callbacks: 'callback',
    destroys: 'destroy',
    dispensers: 'dispenser',
    dispenses: 'dispense',
    dividends: 'dividend',
    files: 'file',
    swaps: 'swap',
    sleeps: 'sleep',
    subtokens: 'token',
}

const TOKEN_FALLBACKS = [
    'fees',
    'bridge-transfers',
    'order_matches',
    'swap_matches',
    'links',
    'prices',
]

const ADDRESS_TABLES = {
    balances: 'balance',
    history: 'history',
    debits: 'debit',
    credits: 'credit',
    fees: 'fee',
    sends: 'send',
    escrows: 'escrow',
    mints: 'mint',
    issues: 'issue',
    batches: 'batch',
    dividends: 'dividend',
    dispensers: 'dispenser',
    orders: 'order',
    destroys: 'destroy',
    dispenses: 'dispense',
    messages: 'message',
    airdrops: 'airdrop',
    broadcasts: 'broadcast',
    links: 'link',
    lists: 'list',
    sleeps: 'sleep',
    swaps: 'swap',
    callbacks: 'callback',
    sweeps: 'sweep',
    files: 'file',
    addresses: 'address',
}

const ADDRESS_FALLBACKS = [
    'executions',
    'stakes',
    'delegations',
    'rewards',
    'order_matches',
    'votes',
    'contracts',
]

function tableLabels(html, tableName) {
    const tablePattern = new RegExp(
        `<table\\b[^>]*\\bid=["']datatable-${tableName}["'][^>]*>[\\s\\S]*?<\\/table>`,
        'i',
    )
    const table = html.match(tablePattern)?.[0]
    const head = table?.match(/<thead\b[^>]*>([\s\S]*?)<\/thead>/i)?.[1]

    expect(table, `datatable-${tableName} must exist`).toBeDefined()
    expect(head, `datatable-${tableName} must have a head`).toBeDefined()

    return [...head.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)]
        .map(([, value]) => value
            .replace(/<[^>]*>/g, '')
            .replaceAll('&amp;', '&')
            .replaceAll('&nbsp;', ' ')
            .replace(/\s+/g, ' ')
            .trim())
        .filter((label) => label && label !== '#')
}

function registryLabels(registry, key) {
    return registry[key].map(({ label }) => label)
}

describe('column registry', () => {
    it('matches every token table head', () => {
        for (const [key, tableName] of Object.entries(TOKEN_TABLES)) {
            expect(registryLabels(TOKEN_COLUMNS, key), key).toEqual(tableLabels(TOKEN_HTML, tableName))
        }
    })

    it('uses token history columns for lists without tables', () => {
        for (const key of TOKEN_FALLBACKS) {
            expect(TOKEN_COLUMNS[key], key).toBe(TOKEN_COLUMNS.history)
        }
    })

    it('matches every address table head', () => {
        for (const [key, tableName] of Object.entries(ADDRESS_TABLES)) {
            expect(registryLabels(ADDRESS_COLUMNS, key), key).toEqual(tableLabels(ADDRESS_HTML, tableName))
        }
    })

    it('uses address history columns for lists without tables', () => {
        for (const key of ADDRESS_FALLBACKS) {
            expect(ADDRESS_COLUMNS[key], key).toBe(ADDRESS_COLUMNS.history)
        }
    })

    it('contains all 56 list keys', () => {
        expect(Object.keys(TOKEN_COLUMNS)).toHaveLength(23)
        expect(Object.keys(ADDRESS_COLUMNS)).toHaveLength(33)
    })

    it('looks up known lists and rejects unknown subjects and keys', () => {
        expect(columnsFor('token', 'history').slice(0, -1)).toEqual(TOKEN_COLUMNS.history)
        expect(columnsFor('token', 'history').at(-1).key).toBe('view')
        expect(columnsFor('address', 'balances')).toBe(ADDRESS_COLUMNS.balances)
        expect(columnsFor('token', 'unknown')).toBeNull()
        expect(columnsFor('address', 'unknown')).toBeNull()
        expect(columnsFor('unknown', 'history')).toBeNull()
    })
})
