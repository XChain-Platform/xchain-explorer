// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { beforeAll, describe, expect, it } from 'vitest';

import { loadMultiChainPage } from '../../src/lists/multiChain.js';
import { chainList, fakeListApi, mergedList, timedRows } from './fakeListApi.js';

const SIZE = 10;
const LISTS = [
    chainList('BTC', 2345, timedRows(7)),
    chainList('DOGE', 4567, timedRows(3)),
    chainList('LTC', 120000, timedRows(0.5)),
];
const COINS = LISTS.map(({ coin }) => coin);

let merged;
let pages;

beforeAll(() => {
    merged = mergedList(LISTS);
    pages = Math.ceil(merged.length / SIZE);
});

function expectedPage(page) {
    return merged.slice((page - 1) * SIZE, page * SIZE);
}

function walker() {
    const api = fakeListApi(LISTS);
    let shown = null;
    return {
        api,
        async go(page) {
            const before = api.reads.length;
            shown = await loadMultiChainPage(
                { read: api.read }, COINS, 'tokens', page, SIZE, undefined, undefined, api.read,
                shown?.cursor,
            );
            return { ...shown, ids: shown.rows.map(({ id }) => id), reads: api.reads.length - before };
        },
        get page() { return shown?.page ?? 1; },
    };
}

// The cursor of page `page` counted straight from the merged list.
function cursorAt(page) {
    const above = merged.slice(0, (page - 1) * SIZE);
    const on = expectedPage(page);
    const count = (ids, coin) => ids.filter((id) => id.startsWith(`${coin}:`)).length;
    return {
        counts: COINS.map((coin) => count(on, coin)),
        key: JSON.stringify(['tokens', COINS, null]),
        page,
        size: SIZE,
        starts: COINS.map((coin) => count(above, coin)),
        totals: LISTS.map(({ total }) => total),
    };
}

describe('all-chains paging walk', () => {
    it('matches the merged list on First, Next x3, Last, Previous x3, First, Next', async () => {
        const walk = walker();
        const steps = ['first', 'next', 'next', 'next', 'last', 'prev', 'prev', 'prev', 'first', 'next'];
        const seen = [];
        for (const step of steps) {
            const target = { first: 1, next: walk.page + 1, prev: walk.page - 1, last: pages }[step];
            const result = await walk.go(target);
            expect(result.page).toBe(target);
            expect(result.ids).toEqual(expectedPage(target));
            expect(result.total).toBe(merged.length);
            expect(result.pages).toBe(pages);
            expect(result.reads).toBeLessThanOrEqual(2 * COINS.length);
            seen.push(target);
        }
        expect(seen).toEqual([1, 2, 3, 4, pages, pages - 1, pages - 2, pages - 3, 1, 2]);
        expect(expectedPage(pages)).toHaveLength(merged.length - (pages - 1) * SIZE);
    });

    it('costs the same reads to turn to page 2 and to page 500', async () => {
        const early = walker();
        await early.go(1);
        const second = await early.go(2);
        const late = fakeListApi(LISTS);
        const fiveHundredth = await loadMultiChainPage(
            { read: late.read }, COINS, 'tokens', 500, SIZE, undefined, undefined, late.read, cursorAt(499),
        );

        expect(second.ids).toEqual(expectedPage(2));
        expect(fiveHundredth.rows.map(({ id }) => id)).toEqual(expectedPage(500));
        expect(late.reads).toHaveLength(second.reads);
        expect(second.reads).toBe(COINS.length);
    });

    it('steps one page from the shown page when asked to jump', async () => {
        const walk = walker();
        await walk.go(1);
        const result = await walk.go(3);

        expect(result.page).toBe(2);
        expect(result.ids).toEqual(expectedPage(2));
    });

    it('reads page 1 when the cursor is for another page size', async () => {
        const walk = walker();
        await walk.go(1);
        const result = await walk.go(2);
        const resized = await loadMultiChainPage(
            { read: walk.api.read }, COINS, 'tokens', 3, 20, undefined, undefined, walk.api.read, result.cursor,
        );

        expect(resized.page).toBe(1);
        expect(resized.rows.map(({ id }) => id)).toEqual(merged.slice(0, 20));
    });
});
