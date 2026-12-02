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

import { ADDRESS_COLUMNS } from '../../src/lists/addressColumns.js'

const EXPLORER_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const OPENAPI = JSON.parse(readFileSync(join(EXPLORER_ROOT, 'docs/openapi.json'), 'utf8'))

function resolveSchema(schema) {
    if (!schema?.$ref) return schema
    const parts = schema.$ref.slice(2).split('/')
    return resolveSchema(parts.reduce((value, part) => value[part], OPENAPI))
}

function rowSchema(listName) {
    const pathName = Object.keys(OPENAPI.paths)
        .find((name) => name.includes(`/{COIN}/api/${listName}/`))
    const response = OPENAPI.paths[pathName].get.responses['200']
    const responseSchema = resolveSchema(response.content['application/json'].schema)
    return resolveSchema(responseSchema.properties.data.items)
}

describe('address column fields', () => {
    it('renders every address column', () => {
        for (const [listName, columns] of Object.entries(ADDRESS_COLUMNS)) {
            for (const column of columns) {
                expect(column.render, `${listName}.${column.label}`).toBeTypeOf('function')
            }
        }
    })

    it('uses keys allowed by each OpenAPI row schema', () => {
        for (const [listName, columns] of Object.entries(ADDRESS_COLUMNS)) {
            const schema = rowSchema(listName)
            for (const column of columns) {
                expect(column.key, `${listName}.${column.label}`).toBeTypeOf('string')
                if (schema.properties) {
                    expect(schema.properties, `${listName}.${column.label}`)
                        .toHaveProperty(column.key)
                } else {
                    expect(schema.type, listName).toBe('object')
                    expect(schema.additionalProperties, listName).not.toBe(false)
                }
            }
        }
    })
})
