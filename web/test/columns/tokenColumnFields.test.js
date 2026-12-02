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

describe('token column fields', () => {
    it('gives every token column a renderer', () => {
        for (const [list, columns] of Object.entries(TOKEN_COLUMNS)) {
            for (const column of columns) {
                expect(column.render, `${list}.${column.label}`).toBeTypeOf('function')
            }
        }
    })

    it('uses declared row schema fields for typed token lists', () => {
        for (const [list, columns] of Object.entries(TOKEN_COLUMNS)) {
            const fields = rowFields(ENDPOINTS[TOKEN_TAB_ENDPOINTS[list]])
            if (fields === null) continue

            for (const column of columns) {
                expect(fields, `${list}.${column.label}`).toContain(column.key)
            }
        }
    })
})
