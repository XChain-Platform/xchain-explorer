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
    chainWindowPlan,
    chainWindowReachable,
    readChainWindow,
} from '../../src/lists/chainWindow.js';
import { chainList, fakeListApi } from './fakeListApi.js';

const TOKENS = chainList('BTC', 121711, (index) => ({ tick: `T${index}` }));

function ids(from, count) {
    return Array.from({ length: count }, (_, index) => `BTC:${from + index}`);
}

async function windowAt(start, count = 10, total = TOKENS.total) {
    const api = fakeListApi([TOKENS]);
    const result = await readChainWindow({
        read: api.read, endpoint: 'tokens', coin: 'BTC', start, count, total,
    });
    return { api, result, rows: result.rows.map(({ id }) => id) };
}

describe('readChainWindow at the top of a list', () => {
    it('sends the plain page query for an aligned page', async () => {
        const first = await windowAt(0, 10, undefined);
        const second = await windowAt(10);

        expect(first.rows).toEqual(ids(0, 10));
        expect(first.api.reads.map(({ query }) => query)).toEqual([{ limit: 10 }]);
        expect(second.rows).toEqual(ids(10, 10));
        expect(second.api.reads.map(({ query }) => query)).toEqual([{ limit: 10, page: 2 }]);
        expect(second.result.total).toBe(121711);
    });

    it('reads an unaligned window in one page when a limit up to 100 holds it', async () => {
        const { api, rows } = await windowAt(13);

        expect(rows).toEqual(ids(13, 10));
        expect(api.reads).toHaveLength(1);
        expect(api.reads[0].query.limit).toBeLessThanOrEqual(100);
    });

    it('reads two pages when no single page can hold the window', () => {
        expect(chainWindowPlan(95, 100, 1000)).toEqual({
            order: 'desc', wanted: 100, limit: 100, pages: [1, 2], sliceStart: 95,
        });
    });

    it('serves offset 100,000 itself from the top', async () => {
        const { api, rows } = await windowAt(100000);

        expect(rows).toEqual(ids(100000, 10));
        expect(api.reads.map(({ query }) => query)).toEqual([{ limit: 10, page: 10001 }]);
    });
});

describe('readChainWindow at the deep end of a list', () => {
    it('reads past 100,000 rows from the bottom in newest-first order', async () => {
        const { api, rows } = await windowAt(120000);

        expect(rows).toEqual(ids(120000, 10));
        expect(api.reads.length).toBeLessThanOrEqual(2);
        expect(api.reads.every(({ query }) => query.sortorder === 'asc')).toBe(true);
    });

    it('returns the true last partial page of a 121,711-row list', async () => {
        const { api, rows } = await windowAt(121710);

        expect(rows).toEqual(['BTC:121710']);
        expect(api.reads.map(({ query }) => query)).toEqual([{ limit: 10, sortorder: 'asc' }]);
    });

    it.each([10, 120000])('makes at most two reads for a window at %s', async (start) => {
        const { api, rows } = await windowAt(start, 10);
        const unaligned = await windowAt(start + 7, 10);

        expect(rows).toEqual(ids(start, 10));
        expect(unaligned.rows).toEqual(ids(start + 7, 10));
        expect(api.reads.length).toBeLessThanOrEqual(2);
        expect(unaligned.api.reads.length).toBeLessThanOrEqual(2);
    });

    it('reports the middle of a list longer than both ends can serve, without reading', async () => {
        const list = chainList('DOGE', 251551, () => ({}));
        const api = fakeListApi([list]);
        const result = await readChainWindow({
            read: api.read, endpoint: 'blocks', coin: 'DOGE', start: 120000, count: 10, total: list.total,
        });

        expect(result).toMatchObject({ rows: [], unreachable: true, reads: 0 });
        expect(api.reads).toHaveLength(0);
        expect(chainWindowReachable(100090, 10, list.total)).toBe(true);
        expect(chainWindowReachable(100091, 10, list.total)).toBe(false);
        expect(chainWindowReachable(151451, 10, list.total)).toBe(true);
    });
});

describe('readChainWindow with grouped rows', () => {
    it('cuts the window after mapRows so a page counts list positions', async () => {
        const legs = (action) => Array.from({ length: 3 }, (_, leg) => ({ action_index: action, leg }));
        const read = async (_endpoint, _params, { query }) => {
            const asc = query.sortorder === 'asc';
            const offset = ((query.page ?? 1) - 1) * query.limit;
            const actions = Array.from({ length: query.limit }, (_, index) => (
                asc ? offset + index : 149999 - offset - index
            )).filter((action) => action >= 0 && action < 150000);
            return { data: actions.flatMap(legs), total: 150000 };
        };
        const group = (rows) => [...Map.groupBy(rows, ({ action_index: action }) => action)]
            .map(([action, sends]) => ({ action, legs: sends.map(({ leg }) => leg) }));

        const window = (start, count) => readChainWindow({
            read, endpoint: 'sends', start, count, total: 150000, mapRows: group,
        });
        const top = await window(13, 5);
        const bottom = await window(149990, 10);

        expect(top.rows.map(({ action }) => action)).toEqual([149986, 149985, 149984, 149983, 149982]);
        expect(bottom.rows.map(({ action }) => action)).toEqual([9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
        expect(bottom.rows.every(({ legs: order }) => order.join() === '0,1,2')).toBe(true);
    });
});
