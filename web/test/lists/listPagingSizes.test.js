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

import {
    LIST_PAGE_SIZES,
    listPageSize,
    listQuery,
    pagerState,
} from '../../src/lists/listPaging.js';

describe('list paging sizes', () => {
    it('exports the supported frozen page sizes', () => {
        expect(LIST_PAGE_SIZES).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
        expect(Object.isFrozen(LIST_PAGE_SIZES)).toBe(true);
    });

    it('uses supported page sizes in list queries', () => {
        expect(listQuery(1, 50)).toEqual({ limit: 50 });
        expect(listQuery(3, 100)).toEqual({ limit: 100, page: 3 });
        expect(listQuery(2)).toEqual({ limit: 10, page: 2 });
    });

    it('normalizes page sizes to supported values', () => {
        expect(listPageSize('50')).toBe(50);
        expect(listPageSize(25)).toBe(30);
        expect(listPageSize(75)).toBe(80);
        expect(listPageSize(0)).toBe(10);
        expect(listPageSize('abc')).toBe(10);
        expect(listPageSize(500)).toBe(100);
        expect(listPageSize(undefined)).toBe(10);
        expect(listPageSize([50])).toBe(10);
        expect(listPageSize(Symbol('50'))).toBe(10);
    });

    it('uses the normalized page size in pager state', () => {
        expect(pagerState(120, 9, 50)).toEqual({
            page: 3,
            pages: 3,
            hasPrev: true,
            hasNext: false,
            hasFirst: true,
            hasLast: false,
        });
        expect(pagerState(120, 1)).toEqual({
            page: 1,
            pages: 12,
            hasPrev: false,
            hasNext: true,
            hasFirst: false,
            hasLast: true,
        });
    });
});
