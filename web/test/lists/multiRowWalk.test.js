// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { readChainWindow } from '../../src/lists/chainWindow.js';
import { loadMultiChainPage } from '../../src/lists/multiChain.js';
import { readListPage } from '../../src/templates/listReads.js';
import { chainList, fakeListApi } from './fakeListApi.js';

// Sends page by action: `limit` and `total` count positions, and each position
// answers one row per leg. A page is 3 positions with every one of their rows
// (the list page itself is at least 10 positions; its window reader is not).
const SIZE = 3;
const legs = (index) => 1 + ((index * 5) % 8);
const SENDS = { path: 'sends', endpoint: 'sends', columns: [] };

function sends(coin, total, step) {
    return chainList(coin, total, (index) => ({
        action_index: 9_000_000 - index,
        block_index: 2_000_000 - Math.floor(index * step),
        timestamp: 3_000_000_000 - Math.floor(index * step),
    }), { legs });
}

function allRows(lists) {
    return lists.flatMap((list) => (
        Array.from({ length: list.total }, (_, index) => list.rowsAt(index).map(({ id }) => id)).flat()
    ));
}

function expectEachOnce(seen, lists) {
    expect([...seen].sort()).toEqual(allRows(lists).sort());
}

describe('multi-row positions', () => {
    it('shows every leg of a page at the top, the deep end and across the reach line', async () => {
        const list = sends('BTC', 200_031, 1);
        const api = fakeListApi([list]);
        const pages = Math.ceil(list.total / 10);
        const visit = async (page) => {
            const response = await readListPage({
                client: { read: api.read }, coin: 'BTC', pageConfig: SENDS, page, rowsPerPage: 10, total: list.total,
            });
            const expected = [];
            for (let p = (page - 1) * 10; p < Math.min(list.total, page * 10); p += 1) {
                expected.push(...list.rowsAt(p).map(({ id }) => id));
            }
            expect(response.data.map(({ id }) => id)).toEqual(expected);
            expect(response.total).toBe(list.total);
        };
        for (const page of [1, 2, 10_009, 10_010, pages - 1, pages]) await visit(page);
        for (const page of [pages, 10_016, 10_015, 1]) await visit(page);
    });

    it('shows every leg of a 3-position window exactly once forward and backward', async () => {
        const list = sends('BTC', 20, 1);
        const api = fakeListApi([list]);
        const windowAt = async (page) => (await readChainWindow({
            read: api.read, endpoint: 'sends', coin: 'BTC', start: (page - 1) * SIZE, count: SIZE,
            total: list.total, positionKey: 'action_index',
        })).rows.map(({ id }) => id);
        for (const order of [[1, 2, 3, 4, 5, 6, 7], [7, 6, 5, 4, 3, 2, 1]]) {
            const seen = [];
            for (const page of order) seen.push(...await windowAt(page));
            expect(new Set(seen).size).toBe(seen.length);
            expectEachOnce(seen, [list]);
        }
    });

    it('shows every leg once walking all chains forward and backward', async () => {
        const lists = [sends('BTC', 14, 2), sends('DOGE', 11, 3), sends('LTC', 7, 1)];
        const api = fakeListApi(lists);
        const coins = lists.map(({ coin }) => coin);
        const load = (page, cursor) => loadMultiChainPage(
            { read: api.read }, coins, 'sends', page, SIZE, undefined, undefined, api.read, cursor,
        );
        let shown = await load(1, null);
        const forward = [...shown.rows];
        const counts = [new Set(shown.rows.map(({ action_index: a, coin }) => `${coin}${a}`)).size];
        while (shown.hasNext) {
            const before = api.reads.length;
            shown = await load(shown.page + 1, shown.cursor);
            expect(api.reads.length - before).toBeLessThanOrEqual(coins.length);
            counts.push(new Set(shown.rows.map(({ action_index: a, coin }) => `${coin}${a}`)).size);
            forward.push(...shown.rows);
        }
        expect(shown.page).toBe(Math.ceil(32 / SIZE));
        expect(counts.slice(0, -1).every((count) => count === SIZE)).toBe(true);
        expect(new Set(forward.map(({ id }) => id)).size).toBe(forward.length);
        expectEachOnce(forward.map(({ id }) => id), lists);

        const backward = [...shown.rows];
        while (shown.hasPrev) {
            shown = await load(shown.page - 1, shown.cursor);
            backward.unshift(...shown.rows);
        }
        expect(backward.map(({ id }) => id)).toEqual(forward.map(({ id }) => id));
    });
});
