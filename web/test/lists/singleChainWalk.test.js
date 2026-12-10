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

import { pagerState } from '../../src/lists/listPaging.js';
import { readListPage } from '../../src/templates/listReads.js';
import { chainList, fakeListApi } from './fakeListApi.js';

const SIZE = 10;
const TOKENS = chainList('BTC', 121711, (index) => ({ tick: `T${index}` }));
const PAGE_CONFIG = { path: 'tokens', endpoint: 'tokens', columns: [] };

function expectedPage(page) {
    const from = (page - 1) * SIZE;
    const count = Math.min(SIZE, TOKENS.total - from);
    return Array.from({ length: count }, (_, index) => `BTC:${from + index}`);
}

describe('single-chain paging walk', () => {
    it('pages a 121,711-row list from the first page to its true last page and back', async () => {
        const api = fakeListApi([TOKENS]);
        let total;
        let page = 1;
        const pages = Math.ceil(TOKENS.total / SIZE);
        const steps = ['first', 'next', 'next', 'next', 'last', 'prev', 'prev', 'prev', 'first', 'next'];
        const shown = [];
        for (const step of steps) {
            page = { first: 1, next: page + 1, prev: page - 1, last: pages }[step];
            const before = api.reads.length;
            const response = await readListPage({
                client: { read: api.read }, coin: 'BTC', pageConfig: PAGE_CONFIG, page, rowsPerPage: SIZE, total,
            });
            total = response.total;
            expect(response.data.map(({ id }) => id)).toEqual(expectedPage(page));
            expect(api.reads.length - before).toBeLessThanOrEqual(2);
            expect(pagerState(total, page, SIZE).pages).toBe(12172);
            shown.push(page);
        }
        expect(shown).toEqual([1, 2, 3, 4, 12172, 12171, 12170, 12169, 1, 2]);
        expect(expectedPage(12172)).toEqual(['BTC:121710']);
    });

    it('sends the plain page query for pages in the top 100,000 rows', async () => {
        const api = fakeListApi([TOKENS]);
        const response = await readListPage({
            client: { read: api.read }, coin: 'BTC', pageConfig: PAGE_CONFIG, page: 10001, rowsPerPage: SIZE, total: TOKENS.total,
        });

        expect(response.data.map(({ id }) => id)).toEqual(expectedPage(10001));
        expect(api.reads).toEqual([{ coin: 'BTC', endpoint: 'tokens', query: { limit: 10, page: 10001 } }]);
    });

    it.each([10002, 11000, 12171])('reads page %s past offset 100,000 in at most two reads', async (page) => {
        const api = fakeListApi([TOKENS]);
        const response = await readListPage({
            client: { read: api.read }, coin: 'BTC', pageConfig: PAGE_CONFIG, page, rowsPerPage: SIZE, total: TOKENS.total,
        });

        expect(response.data.map(({ id }) => id)).toEqual(expectedPage(page));
        expect(api.reads.length).toBeLessThanOrEqual(2);
    });
});
