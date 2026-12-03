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
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { ADDRESS_COLUMNS, TOKEN_COLUMNS } from '../../src/lists/columns.js'
import { VIEW_LISTS, hasViewColumn } from '../../src/lists/viewLists.js'
import { addressEndpoint } from '../../src/pages/address/addressTabs.js'
import { TOKEN_TAB_ENDPOINTS } from '../../src/pages/token/tokenTabs.js'

const EXPLORER_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const ENDPOINTS = JSON.parse(readFileSync(join(EXPLORER_ROOT, 'web/src/api/endpoints.json'), 'utf8'))
const OPENAPI = JSON.parse(readFileSync(join(EXPLORER_ROOT, 'docs/openapi.json'), 'utf8'))
const TOKEN_LISTS = [
    'history', 'mints', 'sends', 'issues', 'fees', 'orders', 'airdrops', 'callbacks',
    'destroys', 'dispensers', 'dispenses', 'dividends', 'files', 'order_matches',
    'swaps', 'swap_matches', 'sleeps', 'links', 'subtokens',
]
const ADDRESS_LISTS = [
    'history', 'debits', 'credits', 'fees', 'executions', 'sends', 'escrows', 'mints',
    'issues', 'batches', 'dividends', 'dispensers', 'orders', 'destroys', 'dispenses',
    'messages', 'airdrops', 'broadcasts', 'links', 'lists', 'order_matches', 'sleeps',
    'swaps', 'contracts', 'callbacks', 'sweeps', 'files', 'addresses',
]

function referencedSchema(schema) {
    return schema?.$ref?.slice(2).split('/').reduce((value, key) => value?.[key], OPENAPI)
}

function schemaParts(schema, seen = new Set()) {
    if (!schema || seen.has(schema)) return []
    seen.add(schema)
    return [
        schema,
        ...schemaParts(referencedSchema(schema), seen),
        ...(schema.allOf ?? []).flatMap((part) => schemaParts(part, seen)),
    ]
}

function propertiesOf(schema) {
    return Object.assign({}, ...schemaParts(schema).map(({ properties = {} }) => properties))
}

function endpointHasViewFields(endpointName) {
    const path = ENDPOINTS[endpointName]?.replace(/\/(token|address|subtoken)$/, '/{TYPE}')
    const response = OPENAPI.paths[path]?.get?.responses?.['200']
    const responseSchema = response?.content?.['application/json']?.schema
    const dataSchema = propertiesOf(responseSchema).data
    const itemSchema = schemaParts(dataSchema).find(({ items }) => items)?.items
    const properties = Object.keys(propertiesOf(itemSchema))
    return properties.includes('action_index') || properties.includes('tx_hash')
}

describe('view list registry', () => {
    it('holds exactly the documented token and address lists', () => {
        expect([...VIEW_LISTS.token]).toEqual(TOKEN_LISTS)
        expect([...VIEW_LISTS.address]).toEqual(ADDRESS_LISTS)
    })

    it('finds supported lists and rejects unsupported lists and subjects', () => {
        expect(hasViewColumn('token', 'history')).toBe(true)
        expect(hasViewColumn('token', 'holders')).toBe(false)
        expect(hasViewColumn('address', 'balances')).toBe(false)
        expect(hasViewColumn('block', 'history')).toBe(false)
    })

    it('only names lists in the column registries', () => {
        for (const key of VIEW_LISTS.token) expect(TOKEN_COLUMNS).toHaveProperty(key)
        for (const key of VIEW_LISTS.address) expect(ADDRESS_COLUMNS).toHaveProperty(key)
    })

    it('matches list row fields derived from the OpenAPI schemas', () => {
        for (const key of Object.keys(TOKEN_COLUMNS)) {
            expect(VIEW_LISTS.token.has(key), `token ${key}`).toBe(
                endpointHasViewFields(TOKEN_TAB_ENDPOINTS[key]),
            )
        }
        for (const key of Object.keys(ADDRESS_COLUMNS)) {
            expect(VIEW_LISTS.address.has(key), `address ${key}`).toBe(
                endpointHasViewFields(addressEndpoint(key)),
            )
        }
    })
})
