/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { describe, expect, it } from 'vitest';

import { loadMultiChainPage } from '../../src/lists/multiChain.js';

function countedClient(fixtures) {
    const reads = [];
    return {
        reads,
        client: {
            read: async (resource, { COIN }, { query }) => {
                reads.push({ coin: COIN, query, resource });
                const rows = fixtures[COIN];
                return { data: rows.slice(0, query.limit), total: rows.length };
            },
        },
    };
}

function market(id, lastUpdated) {
    return { id, last_updated: lastUpdated, tick1: id, tick2: 'XCHAIN' };
}

describe('loadMultiChainPage', () => {
    it('merges by timestamp, block index, and then chain order', async () => {
        const { client } = countedClient({
            TBTC: [
                { block_index: 4, id: 'btc-high', timestamp: 10 },
                { block_index: 2, id: 'btc-low', timestamp: 10 },
            ],
            TDOGE: [
                { block_index: 4, id: 'doge-high', timestamp: 10 },
                { block_index: 99, id: 'doge-older', timestamp: 9 },
            ],
            TLTC: [{ block_index: 100, id: 'ltc-undated' }],
        });

        const result = await loadMultiChainPage(
            client,
            ['TBTC', 'TDOGE', 'TLTC'],
            'tokens',
            1,
            10,
        );

        expect(result.rows).toEqual([
            { block_index: 4, coin: 'TBTC', id: 'btc-high', timestamp: 10 },
            { block_index: 4, coin: 'TDOGE', id: 'doge-high', timestamp: 10 },
            { block_index: 2, coin: 'TBTC', id: 'btc-low', timestamp: 10 },
            { block_index: 99, coin: 'TDOGE', id: 'doge-older', timestamp: 9 },
            { block_index: 100, coin: 'TLTC', id: 'ltc-undated' },
        ]);
    });

    it('returns a global page spanning chains with summed totals and pages', async () => {
        const { client, reads } = countedClient({
            TBTC: [
                { block_index: 9, id: 'b9', timestamp: 9 },
                { block_index: 5, id: 'b5', timestamp: 5 },
                { block_index: 1, id: 'b1', timestamp: 1 },
            ],
            TDOGE: [
                { block_index: 8, id: 'd8', timestamp: 8 },
                { block_index: 4, id: 'd4', timestamp: 4 },
            ],
            TLTC: [
                { block_index: 7, id: 'l7', timestamp: 7 },
                { block_index: 3, id: 'l3', timestamp: 3 },
            ],
        });

        const result = await loadMultiChainPage(
            client,
            ['TBTC', 'TDOGE', 'TLTC'],
            'tokens',
            2,
            3,
        );

        expect(result).toMatchObject({ total: 7, pages: 3 });
        expect(result.rows.map(({ id, coin }) => ({ id, coin }))).toEqual([
            { id: 'b5', coin: 'TBTC' },
            { id: 'd4', coin: 'TDOGE' },
            { id: 'l3', coin: 'TLTC' },
        ]);
        expect(reads).toEqual([
            { coin: 'TBTC', query: { limit: 6 }, resource: 'tokens' },
            { coin: 'TDOGE', query: { limit: 6 }, resource: 'tokens' },
            { coin: 'TLTC', query: { limit: 6 }, resource: 'tokens' },
        ]);
    });

    it('keeps the read count to one window per chain at two page sizes', async () => {
        const fixtures = {
            TBTC: Array.from({ length: 100 }, (_, timestamp) => ({ timestamp })),
            TDOGE: Array.from({ length: 100 }, (_, timestamp) => ({ timestamp })),
            TLTC: Array.from({ length: 100 }, (_, timestamp) => ({ timestamp })),
        };
        const small = countedClient(fixtures);
        const large = countedClient(fixtures);

        await loadMultiChainPage(small.client, ['TBTC', 'TDOGE', 'TLTC'], 'tokens', 1, 2);
        await loadMultiChainPage(large.client, ['TBTC', 'TDOGE', 'TLTC'], 'tokens', 1, 50);

        expect(small.reads).toHaveLength(3);
        expect(large.reads).toHaveLength(3);
        expect(small.reads.map(({ query }) => query)).toEqual([
            { limit: 2 },
            { limit: 2 },
            { limit: 2 },
        ]);
        expect(large.reads.map(({ query }) => query)).toEqual([
            { limit: 50 },
            { limit: 50 },
            { limit: 50 },
        ]);
    });
});

describe('multiChainSort', () => {
    const fixtures = {
        TBTC: [market('btc-new', '1796061939'), market('btc-tie', '1796061934')],
        TDOGE: [
            market('doge-new', '1796061938'),
            market('doge-mid', '1796061935'),
            market('doge-tie', '1796061934'),
        ],
        TLTC: [
            market('ltc-new', '1796061937'),
            market('ltc-mid', '1796061936'),
            market('ltc-tie', '1796061934'),
        ],
    };

    it('pages newest-first rows across chains with chain-ordered ties', async () => {
        const first = countedClient(fixtures);
        const second = countedClient(fixtures);
        const page1 = await loadMultiChainPage(
            first.client, ['TBTC', 'TDOGE', 'TLTC'], 'markets', 1, 8, 'last_updated',
        );
        const page2 = await loadMultiChainPage(
            second.client, ['TBTC', 'TDOGE', 'TLTC'], 'markets', 2, 3, 'last_updated',
        );

        expect(page1.rows.map(({ id, coin }) => [id, coin])).toEqual([
            ['btc-new', 'TBTC'], ['doge-new', 'TDOGE'], ['ltc-new', 'TLTC'],
            ['ltc-mid', 'TLTC'], ['doge-mid', 'TDOGE'], ['btc-tie', 'TBTC'],
            ['doge-tie', 'TDOGE'], ['ltc-tie', 'TLTC'],
        ]);
        expect(page2.rows.map(({ id, coin }) => [id, coin])).toEqual([
            ['ltc-mid', 'TLTC'], ['doge-mid', 'TDOGE'], ['btc-tie', 'TBTC'],
        ]);
        expect([first.reads.length, second.reads.length]).toEqual([3, 3]);
        expect(first.reads.map(({ query }) => query)).toEqual(Array(3).fill({ limit: 8 }));
        expect(second.reads.map(({ query }) => query)).toEqual(Array(3).fill({ limit: 6 }));
    });

    it('keeps the existing merge when no sort field is passed', async () => {
        const { client } = countedClient(fixtures);
        const result = await loadMultiChainPage(
            client, ['TBTC', 'TDOGE', 'TLTC'], 'markets', 1, 8,
        );

        expect(result.rows.map(({ id }) => id)).toEqual([
            'btc-new', 'btc-tie', 'doge-new', 'doge-mid',
            'doge-tie', 'ltc-new', 'ltc-mid', 'ltc-tie',
        ]);
    });
});
