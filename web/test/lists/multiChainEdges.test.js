// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';

import { loadMultiChainPage } from '../../src/lists/multiChain.js';
import { cursorFromUrl, cursorReach, cursorToUrl } from '../../src/lists/multiChainCursor.js';
import { chainList, fakeListApi, mergedList, timedRows } from './fakeListApi.js';

const SIZE = 10;

async function walkAll(lists, direction) {
    const api = fakeListApi(lists);
    const coins = lists.map(({ coin }) => coin);
    const load = (page, cursor) => loadMultiChainPage(
        { read: api.read }, coins, 'tokens', page, SIZE, undefined, undefined, api.read, cursor,
    );
    let shown = await load(1, null);
    if (direction === 'backward') shown = await load(shown.pages, shown.cursor);
    const ids = [...shown.rows.map(({ id }) => id)];
    while (direction === 'forward' ? shown.page < shown.pages : shown.page > 1) {
        shown = await load(shown.page + (direction === 'forward' ? 1 : -1), shown.cursor);
        ids.push(...shown.rows.map(({ id }) => id));
    }
    return ids;
}

describe('all-chains paging when a chain is out of merge order', () => {
    // BTC row 5 is newer than row 4 in the API's own order, as a block
    // timestamp that runs backwards would be.
    const inverted = (index) => ({
        block_index: 1000 - index,
        timestamp: index === 5 ? 1_999_999_999 : 2_000_000_000 - index * 4,
    });
    const lists = [
        chainList('BTC', 57, inverted),
        chainList('DOGE', 43, timedRows(5)),
        chainList('LTC', 31, timedRows(6)),
    ];
    const everyRow = lists.flatMap((list) => Array.from({ length: list.total }, (_, index) => `${list.coin}:${index}`));

    it.each(['forward', 'backward'])('shows every row exactly once walking %s', async (direction) => {
        const ids = await walkAll(lists, direction);

        expect(ids).toHaveLength(everyRow.length);
        expect(new Set(ids).size).toBe(everyRow.length);
        expect([...ids].sort()).toEqual([...everyRow].sort());
    });
});

describe('all-chains paging with a chain longer than both ends can serve', () => {
    const lists = [
        chainList('BTC', 50, timedRows(1, 2_100_000_000)),
        chainList('DOGE', 251551, timedRows(1)),
    ];

    it('reaches the true last page and steps back from it', async () => {
        const merged = mergedList(lists);
        const pages = Math.ceil(merged.length / SIZE);
        const api = fakeListApi(lists);
        const load = (page, cursor) => loadMultiChainPage(
            { read: api.read }, ['BTC', 'DOGE'], 'blocks', page, SIZE, undefined, undefined, api.read, cursor,
        );
        const first = await load(1, null);
        const last = await load(pages, first.cursor);
        const previous = await load(pages - 1, last.cursor);

        expect(last.rows.map(({ id }) => id)).toEqual(merged.slice((pages - 1) * SIZE));
        expect(previous.rows.map(({ id }) => id)).toEqual(merged.slice((pages - 2) * SIZE, (pages - 1) * SIZE));
        expect(last).toMatchObject({ page: pages, hasNext: false, hasPrev: true });
    });

    it('stops Next where the long chain reaches the unreachable middle', () => {
        const cursor = {
            counts: [0, 10], page: 10015, size: SIZE, starts: [50, 100080], totals: [50, 251551],
        };

        expect(cursorReach(cursor)).toEqual({ hasNext: true, hasPrev: true });
        expect(cursorReach({ ...cursor, starts: [50, 100090] })).toEqual({ hasNext: false, hasPrev: true });
    });
});

describe('all-chains composite cursor URL state', () => {
    it('round trips JSON keys and rejects malformed percent encoding', () => {
        const key = JSON.stringify(['votes', ['BTC', 'DOGE'], null]);
        const cursor = {
            counts: [4, 6], key, page: 9, size: SIZE,
            starts: [30, 50], totals: [120, 180],
            keys: [{ 30: '[900,3,8,1]' }, { 50: '[700,4,9,2]' }],
        };
        const encoded = cursorToUrl(cursor);

        expect(cursorFromUrl(encoded, { page: 9, key, size: SIZE, chainCount: 2 }))
            .toEqual(cursor);
        expect(cursorFromUrl('u.4.3c.j%ZZ', { page: 9, key, size: SIZE, chainCount: 1 }))
            .toBeNull();
    });
});
