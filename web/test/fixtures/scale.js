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

const INDEX_KEYS = ['action_index', 'tx_index']

export function scaleList (body, n, { key = 'data' } = {}) {
  const source = body?.[key]

  if (!Array.isArray(source) || source.length === 0) {
    throw new TypeError(`body.${key} must be a non-empty array`)
  }
  if (!Number.isInteger(n) || n <= 0) {
    throw new TypeError('n must be a positive integer')
  }

  const maxima = Object.fromEntries(INDEX_KEYS.map(indexKey => [
    indexKey,
    source.reduce((maximum, row) => {
      const value = row?.[indexKey]
      return typeof value === 'string' && /^\d+$/.test(value)
        ? maximum === undefined || BigInt(value) > maximum
          ? BigInt(value)
          : maximum
        : maximum
    }, undefined)
  ]))

  const rows = Array.from({ length: n }, (_, index) => {
    const row = structuredClone(source[index % source.length])

    if (index >= source.length) {
      const added = BigInt(index - source.length + 1)
      for (const indexKey of INDEX_KEYS) {
        if (typeof row?.[indexKey] === 'string' && /^\d+$/.test(row[indexKey])) {
          row[indexKey] = String(maxima[indexKey] + added)
        }
      }
    }

    return row
  })

  return {
    ...body,
    [key]: rows,
    ...(typeof body.total === 'number' ? { total: n } : {})
  }
}

export function scaleActions (tx, n) {
  return scaleList(tx, n, { key: 'actions' })
}
