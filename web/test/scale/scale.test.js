/*********************************************************************
 *
 * Copyright (c) 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *********************************************************************/

import { describe, expect, it } from 'vitest'

import { scaleActions, scaleList } from '../fixtures/scale.js'

const recordedList = () => ({
  data: [
    { action_index: '7', tx_index: '40', payload: { amount: '10' } },
    { action_index: '11', tx_index: '44', payload: { amount: '20' } },
    { action_index: '13', tx_index: '49', payload: { amount: '30' } }
  ],
  total: 3,
  next_cursor: 'recorded-cursor'
})

describe('scaleList', () => {
  it.each([10, 50])('scales three rows to %i with unique indexes', count => {
    const source = recordedList()
    const scaled = scaleList(source, count)

    expect(scaled.data).toHaveLength(count)
    expect(scaled.total).toBe(count)
    expect(scaled.next_cursor).toBe(source.next_cursor)
    expect(scaled.data.slice(0, source.data.length)).toEqual(source.data)
    expect(new Set(scaled.data.map(row => row.action_index)).size).toBe(count)
    expect(new Set(scaled.data.map(row => row.tx_index)).size).toBe(count)
  })

  it('does not add tx_index when the source row has none', () => {
    const source = {
      data: [
        { action_index: '1', tx_index: '5' },
        { action_index: '2', label: 'without transaction index' }
      ]
    }

    const scaled = scaleList(source, 4)

    expect(scaled.data[3]).not.toHaveProperty('tx_index')
  })

  it('continues indexes above Number.MAX_SAFE_INTEGER exactly', () => {
    const source = {
      data: [{ action_index: '9007199254740993', tx_index: '9007199254740993' }]
    }

    const scaled = scaleList(source, 3)

    expect(scaled.data.map(row => row.action_index)).toEqual([
      '9007199254740993',
      '9007199254740994',
      '9007199254740995'
    ])
    expect(scaled.data.map(row => row.tx_index)).toEqual([
      '9007199254740993',
      '9007199254740994',
      '9007199254740995'
    ])
  })

  it('keeps the first n rows when count is below the source length', () => {
    const source = recordedList()
    const scaled = scaleList(source, 2)

    expect(scaled.data).toEqual(source.data.slice(0, 2))
    expect(scaled.total).toBe(2)
  })

  it('leaves its input unchanged', () => {
    const source = recordedList()
    const snapshot = structuredClone(source)

    const scaled = scaleList(source, 10)

    expect(source).toEqual(snapshot)
    expect(scaled).not.toBe(source)
    expect(scaled.data[0]).not.toBe(source.data[0])
    expect(scaled.data[0].payload).not.toBe(source.data[0].payload)
  })

  it.each([
    [undefined, 1],
    [{ data: null }, 1],
    [{ data: {} }, 1],
    [{ data: [] }, 1],
    [{ data: [{}] }, 0],
    [{ data: [{}] }, -1],
    [{ data: [{}] }, 1.5]
  ])('throws TypeError for invalid body or count %#', (body, count) => {
    expect(() => scaleList(body, count)).toThrow(TypeError)
  })
})

describe('scaleActions', () => {
  it('scales recorded transaction actions without changing transaction fields', () => {
    const transaction = {
      tx_hash: 'abc123',
      tx_data: 'recorded transaction data',
      block_index: '700',
      actions: [
        { action_index: '4', tx_index: '21', type: 'send' },
        { action_index: '8', tx_index: '22', type: 'receive' }
      ]
    }
    const snapshot = structuredClone(transaction)

    const scaled = scaleActions(transaction, 20)

    expect(scaled.actions).toHaveLength(20)
    expect(scaled.tx_hash).toBe(transaction.tx_hash)
    expect(scaled.tx_data).toBe(transaction.tx_data)
    expect(scaled.block_index).toBe(transaction.block_index)
    expect(transaction).toEqual(snapshot)
  })
})
