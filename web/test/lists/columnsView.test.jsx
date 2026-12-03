// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import {
    ADDRESS_COLUMNS, TOKEN_COLUMNS, VIEW_LISTS, columnsFor,
} from '../../src/lists/columns.js'
import { hasViewColumn, VIEW_LISTS as SOURCE_VIEW_LISTS } from '../../src/lists/viewLists.js'
import { DataTable } from '../../src/parts/DataTable.jsx'

afterEach(cleanup)

const REGISTRIES = {
    token: TOKEN_COLUMNS,
    address: ADDRESS_COLUMNS,
}

describe('view columns', () => {
    it('appends one View column to every supported list and caches each answer', () => {
        for (const [subject, registry] of Object.entries(REGISTRIES)) {
            for (const [key, registryColumns] of Object.entries(registry)) {
                const columns = columnsFor(subject, key)
                expect(columnsFor(subject, key), `${subject} ${key}`).toBe(columns)

                if (hasViewColumn(subject, key)) {
                    expect(columns.at(-1), `${subject} ${key}`).toMatchObject({
                        key: 'view',
                        label: 'View',
                        align: 'right',
                        width: '7rem',
                    })
                    expect(columns.filter(({ key: columnKey }) => columnKey === 'view')).toHaveLength(1)
                    expect(columns.slice(0, -1)).toHaveLength(registryColumns.length)
                    registryColumns.forEach((column, index) => expect(columns[index]).toBe(column))
                } else {
                    expect(columns).toBe(registryColumns)
                    expect(columns.some(({ key: columnKey }) => columnKey === 'view')).toBe(false)
                }
            }
        }
    })

    it('keeps unsupported registries unchanged and re-exports the registry object', () => {
        expect(columnsFor('token', 'holders')).toBe(TOKEN_COLUMNS.holders)
        expect(columnsFor('address', 'balances')).toBe(ADDRESS_COLUMNS.balances)
        expect(VIEW_LISTS).toBe(SOURCE_VIEW_LISTS)

        for (const registry of Object.values(REGISTRIES)) {
            for (const columns of Object.values(registry)) {
                expect(columns.some(({ key }) => key === 'view')).toBe(false)
            }
        }
    })

    it('renders the appended action link', () => {
        const columns = columnsFor('token', 'history')
        render(<DataTable
            columns={[columns.at(-1)]}
            context={{ coin: 'TBTC' }}
            rows={[{ action_index: 593 }]}
        />)

        expect(screen.getByRole('link', { name: 'View action 593' }).getAttribute('href'))
            .toBe('/TBTC/action/593')
    })
})
