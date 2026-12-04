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
import { resolve } from 'node:path'
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { TOKEN_COLUMNS } from '../../src/lists/columns.js'
import { TOKEN_TAB_ENDPOINTS } from '../../src/pages/token/tokenTabs.js'
import { matchTemplate } from '../../tools/lock-openapi.mjs'

const EXPLORER_ROOT = resolve(process.cwd())
const OPENAPI = JSON.parse(readFileSync(resolve(EXPLORER_ROOT, 'docs/openapi.json'), 'utf8'))
const ENDPOINTS = JSON.parse(readFileSync(resolve(EXPLORER_ROOT, 'web/src/api/endpoints.json'), 'utf8'))

function resolveSchema(schema) {
    if (!schema?.$ref) return schema
    return OPENAPI.components.schemas[schema.$ref.split('/').at(-1)]
}

function schemaProperties(schema) {
    const resolved = resolveSchema(schema)
    const own = Object.keys(resolved?.properties ?? {})
    const inherited = (resolved?.allOf ?? []).flatMap(schemaProperties)
    return [...new Set([...own, ...inherited])]
}

function rowFields(template) {
    const path = matchTemplate(template, OPENAPI)
    expect(path, template).not.toBeNull()

    const response = OPENAPI.paths[path].get.responses['200']
        .content['application/json'].schema
    const body = resolveSchema(response)
    const row = body?.properties?.data?.items ?? (body?.type === 'array' ? body.items : null)
    const fields = schemaProperties(row)
    return fields.length > 0 ? fields : null
}

function sampleValue(field) {
    if (field === 'action') return 'UNKNOWN'
    if (field === 'details') return {}
    if (field === 'timestamp') return 1
    return '1'
}

function renderedFields(column, fields, populated) {
    const reads = new Set()
    const values = populated
        ? Object.fromEntries(fields.map((field) => [field, sampleValue(field)]))
        : {}
    const row = new Proxy(values, {
        get(target, property, receiver) {
            if (typeof property === 'string' && property !== 'undefined') reads.add(property)
            if (!populated && property === 'action') return 'UNKNOWN'
            if (!populated && property === 'details') return {}
            return Reflect.get(target, property, receiver)
        },
        ownKeys() {
            return []
        },
    })

    column.render(row, 0, { coin: 'XCP' })
    return reads
}

describe('token column fields', () => {
    it('gives every token column a renderer', () => {
        for (const [list, columns] of Object.entries(TOKEN_COLUMNS)) {
            for (const column of columns) {
                expect(column.render, `${list}.${column.label}`).toBeTypeOf('function')
            }
        }
    })

    it('uses declared and rendered row schema fields for typed token lists', () => {
        for (const [list, columns] of Object.entries(TOKEN_COLUMNS)) {
            const fields = rowFields(ENDPOINTS[TOKEN_TAB_ENDPOINTS[list]])
            if (fields === null) continue

            for (const column of columns) {
                if (column.key !== undefined) {
                    expect(fields, `${list}.${column.label}`).toContain(column.key)
                    if (column.label !== 'Locks') {
                        const rendered = new Set([
                            ...renderedFields(column, fields, true),
                            ...renderedFields(column, fields, false),
                        ])
                        expect(rendered, `${list}.${column.label} renders its key`)
                            .toContain(column.key)
                    }
                }
            }
        }
    })

    it('renders history details without declaring an unrelated surrogate key', () => {
        const column = TOKEN_COLUMNS.history[3]
        const fields = rowFields(ENDPOINTS[TOKEN_TAB_ENDPOINTS.history])
        const rendered = renderedFields(column, fields, true)

        expect(column.key).toBeUndefined()
        expect(rendered).toContain('details')
        expect(rendered).not.toContain('action_index')
    })

    it('does not substitute unrelated holder fields for unavailable values', () => {
        const row = { address: 'holder', amount: '123' }
        expect(TOKEN_COLUMNS.holders[2].render(row)).toBe('\u2013')
        expect(TOKEN_COLUMNS.holders[3].render(row)).toBe('\u2013')
    })

    it('reads every supported lock field and renders lock icons in fixed order', () => {
        const column = TOKEN_COLUMNS.issues.at(-1)
        const fields = [
            'lock_callback',
            'lock_sleep',
            'lock_description',
            'lock_max_mint',
            'lock_mint_supply',
            'lock_mint',
            'lock_max_supply',
        ]
        const rendered = renderedFields(column, fields, true)
        const view = render(column.render(Object.fromEntries(fields.map((field) => [field, '1']))))

        expect(rendered).toEqual(new Set(fields))
        expect([...view.container.querySelectorAll('svg')].map((icon) => (
            icon.getAttribute('aria-label')
        ))).toEqual([
            'Max supply locked',
            'Mint locked',
            'Mint supply locked',
            'Max mint locked',
            'Description locked',
            'Sleep locked',
            'Callback locked',
        ])
    })
})
