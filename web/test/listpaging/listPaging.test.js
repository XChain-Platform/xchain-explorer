// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';

import { createClient } from '../../src/api/client.js';
import {
    listQuery,
    maxListPage,
    pageCount,
    pageReachable,
    pagerState,
} from '../../src/lists/listPaging.js';

describe('list paging', () => {
    it('calculates the deepest page a top-down query can name', () => {
        expect(maxListPage()).toBe(10000);
        expect(maxListPage(100)).toBe(1000);
    });

    it.each([1, 0, -3, 1.5, 'x', undefined])(
        'normalizes opening page %s to a limit-only query',
        (page) => {
            expect(listQuery(page)).toEqual({ limit: 10 });
        },
    );

    it('includes normalized later pages after the limit', () => {
        expect(listQuery(2)).toEqual({ limit: 10, page: 2 });
        expect(listQuery('3')).toEqual({ limit: 10, page: 3 });
    });

    it('caps queries at the deepest supported page', () => {
        expect(listQuery(5000)).toEqual({ limit: 10, page: 5000 });
    });

    it.each([
        [0, 0],
        [null, 0],
        ['abc', 0],
        [-5, 0],
        [25, 3],
        [26, 3],
        ['51', 6],
        [10000000, 1000000],
        [121711, 12172],
    ])('calculates pageCount(%s) as %s', (total, pages) => {
        expect(pageCount(total)).toBe(pages);
    });

    it('describes middle, capped, and empty pager states', () => {
        expect(pagerState(60, 2)).toEqual({
            page: 2,
            pages: 6,
            hasPrev: true,
            hasNext: true,
            hasFirst: true,
            hasLast: true,
        });
        expect(pagerState(60, 9)).toEqual({
            page: 6,
            pages: 6,
            hasPrev: true,
            hasNext: false,
            hasFirst: true,
            hasLast: false,
        });
        expect(pagerState(0, 4)).toEqual({
            page: 1,
            pages: 0,
            hasPrev: false,
            hasNext: false,
            hasFirst: false,
            hasLast: false,
        });
    });

    it('pages a 121,711-row list to its true last page', () => {
        expect(pagerState(121711, 12172)).toEqual({
            page: 12172,
            pages: 12172,
            hasPrev: true,
            hasNext: false,
            hasFirst: true,
            hasLast: false,
        });
        expect(pagerState(121711, 10001)).toMatchObject({ hasPrev: true, hasNext: true });
    });

    it('stops Next and Previous only at the unreachable middle of a very long list', () => {
        // 251,551 rows: a page read starts at offset 100,000 at most from either
        // end and holds 100 rows at most, so rows 100,100 to 151,450 are out of reach.
        expect(pageReachable(10010, 251551, 10)).toBe(true);
        expect(pageReachable(10011, 251551, 10)).toBe(false);
        expect(pageReachable(15146, 251551, 10)).toBe(false);
        expect(pageReachable(15147, 251551, 10)).toBe(true);
        expect(pagerState(251551, 10010, 10)).toMatchObject({
            hasNext: false, hasLast: true, hasPrev: true, hasFirst: true,
        });
        expect(pagerState(251551, 15147, 10)).toMatchObject({
            hasNext: true, hasLast: true, hasPrev: false, hasFirst: true,
        });
    });

    it('builds the exact client URLs for opening and later pages', () => {
        const client = createClient({
            templates: { sends: '/{COIN}/api/sends/{QUERY}/{TYPE}' },
            isCoin: () => true,
        });
        const params = { COIN: 'TBTC', QUERY: 'XCHAIN', TYPE: 'token' };

        expect(client.url('sends', params, listQuery(1))).toMatch(/\?limit=10$/);
        expect(client.url('sends', params, listQuery(2))).toMatch(/\?limit=10&page=2$/);
    });
});
