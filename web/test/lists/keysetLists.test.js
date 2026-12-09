// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

import { KEYSET_LISTS, keysetKey, positionKey } from '../../src/lists/keysetLists.js';

const require = createRequire(import.meta.url);
const { KEYSET_METHODS, keysetColumn } = require('../../../src/db/query_sql/keyset.js');
const { cursorField } = require('../../../src/db/query_sql/offset_cursors.js');

// The two lists another change adds to the API's keyset set, with their keys.
const ADDED = ['getBlocks', 'getPriceSnapshots'];
const snake = (method) => method.slice(3).replace(/[A-Z]/g, (c, i) => (i ? '_' : '') + c.toLowerCase());

describe('KEYSET_LISTS', () => {
    it('names exactly the API keyset methods plus blocks and price snapshots', () => {
        const methods = Object.values(KEYSET_LISTS).map(({ method }) => method).sort();
        expect(methods).toEqual([...new Set([...KEYSET_METHODS, ...ADDED])].sort());
    });

    it('keys each list on the API cursor column and its own route segment', () => {
        Object.entries(KEYSET_LISTS).forEach(([segment, { method, key }]) => {
            expect(segment).toBe(snake(method));
            const column = KEYSET_METHODS.has(method)
                ? keysetColumn(method)
                : cursorField(method).replace(/^\w+\./, '');
            expect(key).toBe(column);
        });
    });

    it('answers client endpoints from their API route', () => {
        expect(keysetKey('blocks')).toBe('block_index');
        expect(keysetKey('priceSnapshots')).toBe('id');
        expect(keysetKey('sends')).toBeNull();
        expect(positionKey('sends')).toBe('action_index');
        expect(positionKey('addressDestroys')).toBe('action_index');
        expect(positionKey('blocks')).toBeNull();
    });
});
