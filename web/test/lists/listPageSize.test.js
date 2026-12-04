// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { beforeEach, describe, expect, it } from 'vitest';

import { listQuery, pageCount } from '../../src/lists/listPaging.js';

beforeEach(() => {
    window.localStorage.clear();
});

describe('list page size preference', () => {
    it('uses the stored rows preference in queries and page counts', () => {
        window.localStorage.setItem('xchain-explorer.pref.rows', '50');

        expect(listQuery(1)).toEqual({ limit: 50 });
        expect(pageCount(120)).toBe(3);
    });

    it('uses the default page size when no preference is stored', () => {
        expect(listQuery(1)).toEqual({ limit: 10 });
    });
});
