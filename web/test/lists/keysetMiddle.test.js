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

import { pageStep, pagerState } from '../../src/lists/listPaging.js';
import { loadMultiChainPage } from '../../src/lists/multiChain.js';
import { readListPage } from '../../src/templates/listReads.js';
import { chainList, fakeListApi } from './fakeListApi.js';

const SIZE = 10;
const TOTAL = 251551;
const BLOCKS = { path: 'blocks', endpoint: 'blocks', columns: [] };
const SENDS = { path: 'sends', endpoint: 'sends', columns: [] };

function dogeBlocks() {
    return chainList('DOGE', TOTAL, (index) => ({ block_index: TOTAL - index, timestamp: 2e9 - index }), {
        key: 'block_index',
    });
}

function ids(coin, from, count = SIZE) {
    return Array.from({ length: count }, (_, index) => `${coin}:${from + index}`);
}

describe('single-chain keyset paging through the middle of DOGE blocks', () => {
    it('walks Next from page 10,000 to 10,020 and back with one read a turn', async () => {
        const api = fakeListApi([dogeBlocks()]);
        let shown = { total: TOTAL };
        const visit = async (page) => {
            const before = api.reads.length;
            const response = await readListPage({
                client: { read: api.read }, coin: 'DOGE', pageConfig: BLOCKS, page, rowsPerPage: SIZE,
                total: shown.total, anchor: shown.anchor,
            });
            shown = response;
            expect(response.data.map(({ id }) => id)).toEqual(ids('DOGE', (page - 1) * SIZE));
            expect(api.reads.length - before).toBe(1);
            return api.reads.at(-1).query;
        };
        await visit(10000);
        const middle = [];
        for (let page = 10001; page <= 10020; page += 1) middle.push(await visit(page));
        for (let page = 10019; page >= 10000; page -= 1) middle.push(await visit(page));

        expect(middle.some(({ before }) => before !== undefined)).toBe(true);
        expect(middle.some(({ after }) => after !== undefined)).toBe(true);
        expect(middle.every(({ page }) => page === undefined || page * SIZE <= 100100)).toBe(true);
    });

    it('keeps Next and Previous enabled across the middle of a keyset list', () => {
        expect(pagerState(TOTAL, 10011, SIZE, true)).toMatchObject({ hasNext: true, hasPrev: true });
        expect(pagerState(TOTAL, 10012, SIZE, false)).toMatchObject({ hasNext: false, hasPrev: false });
    });

    it('steps a second click one page from the shown page in the middle', () => {
        expect(pageStep(10013, 10011, TOTAL, SIZE, true)).toBe(10012);
        expect(pageStep(10009, 10011, TOTAL, SIZE, true)).toBe(10009);
        expect(pageStep(10012, 10011, TOTAL, SIZE, true)).toBe(10012);
    });
});

describe('single-chain grouped-row keyset paging through the middle of sends', () => {
    it('serves First, Previous, Next, Last and a middle page without a deep page URL', async () => {
        const sends = chainList('DOGE', TOTAL, (index) => ({
            action_index: TOTAL - index,
            timestamp: 2e9 - index,
        }), { key: 'action_index', legs: (index) => 1 + (index % 3) });
        const api = fakeListApi([sends]);
        let shown = { total: TOTAL };
        const visit = async (page) => {
            shown = await readListPage({
                client: { read: api.read }, coin: 'DOGE', pageConfig: SENDS, page,
                rowsPerPage: SIZE, total: shown.total, anchor: shown.anchor,
            });
            expect(shown.data.length).toBeGreaterThan(0);
        };

        await visit(1);
        await visit(10001);
        expect(shown.anchor?.keys).toHaveLength(SIZE);
        for (let page = 10002; page <= 10013; page += 1) await visit(page);
        for (let page = 10012; page >= 10001; page -= 1) await visit(page);
        await visit(Math.ceil(TOTAL / SIZE));

        expect(api.reads.map(({ query }) => query)).toContainEqual(
            expect.objectContaining({ before: expect.anything() }),
        );
        expect(api.reads.some(({ query }) => query.after !== undefined)).toBe(true);
        expect(api.reads.every(({ query }) => (
            query.page === undefined || (query.page - 1) * query.limit <= 100000
        ))).toBe(true);
    });
});

describe('all-chains keyset paging through the middle of DOGE blocks', () => {
    it('walks Next from page 10,000 to 10,020 and back, at most one read a chain a turn', async () => {
        const btc = chainList('BTC', 50, (index) => ({ block_index: 1_000_000 - index, timestamp: 3e9 - index }), {
            key: 'block_index',
        });
        const doge = dogeBlocks();
        const api = fakeListApi([btc, doge]);
        const dogeStart = (10000 - 1) * SIZE - 50;
        const keysAt = (list, positions) => Object.fromEntries(positions.map((p) => [p, list.bareAt(p).block_index]));
        let shown = {
            cursor: {
                counts: [0, SIZE],
                key: JSON.stringify(['blocks', ['BTC', 'DOGE'], null]),
                keys: [keysAt(btc, [49]), keysAt(doge, [dogeStart - 1, dogeStart, dogeStart + 9, dogeStart + 10])],
                page: 10000,
                size: SIZE,
                starts: [50, dogeStart],
                totals: [50, TOTAL],
            },
        };
        const visit = async (page) => {
            const before = api.reads.length;
            shown = await loadMultiChainPage(
                { read: api.read }, ['BTC', 'DOGE'], 'blocks', page, SIZE, undefined, undefined, api.read, shown.cursor,
            );
            expect(shown.page).toBe(page);
            expect(shown.rows.map(({ id }) => id)).toEqual(ids('DOGE', (page - 1) * SIZE - 50));
            expect(api.reads.length - before).toBeLessThanOrEqual(2);
            expect(shown).toMatchObject({ hasNext: true, hasPrev: true });
        };
        for (let page = 10001; page <= 10020; page += 1) await visit(page);
        for (let page = 10019; page >= 10000; page -= 1) await visit(page);

        expect(api.reads.some(({ query }) => query.before !== undefined)).toBe(true);
        expect(api.reads.some(({ query }) => query.after !== undefined)).toBe(true);
    });
});
