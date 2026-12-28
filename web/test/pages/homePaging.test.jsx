/*********************************************************************
 *
 * Copyright (c) 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *********************************************************************/

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HomePage } from '../../src/pages/home/HomePage.jsx';
import {
    loadHomeActionsPage,
} from '../../src/lists/multiChain.js';
import { loadHome, loadHomeBlocksPage } from '../../src/pages/home/loadHome.js';
import {
    actionWindowPlan,
    newestBlocksAcross,
    windowPlan,
} from '../../src/pages/home/homePaging.js';
import partStyles from '../../src/parts/parts.module.css';
import { chainList, fakeListApi, mergedList, timedRows } from '../lists/fakeListApi.js';

const COIN = 'TBTC';
const source = 'tb1qsource000000000000000000000000000000000';
const destination = 'tb1qdestination0000000000000000000000000000000';

function rowsFor(resource) {
    if (resource === 'blocks') {
        return Array.from({ length: 51 }, (_, index) => ({
            actions: {},
            block_index: String(51 - index),
            timestamp: String(51 - index),
        }));
    }
    if (resource === 'history') {
        return Array.from({ length: 51 }, (_, index) => ({
            action: 'SEND',
            action_index: String(51 - index),
            details: { amount: '1', destination, source, tick: 'XCHAIN' },
            timestamp: String(51 - index),
        }));
    }
    return Array.from({ length: 51 }, (_, index) => ({
        action_index: String(51 - index),
        source,
    }));
}

function initialHome(limit) {
    return {
        network: {
            coin: { price: { usd: 1 } },
            fee: { low: 1 },
            network: { block: 51 },
            totals: { tokens: 1 },
        },
        blocks: { data: rowsFor('blocks').slice(0, limit), total: 51 },
        history: { data: rowsFor('history').slice(0, limit), total: 51 },
        actionsTotal: 51,
    };
}

function pagingClient() {
    return {
        readNetwork: async () => ({
            coin: { price: { usd: 1 } },
            fee: { low: 1 },
            network: { block: 51 },
            totals: { tokens: 1 },
        }),
        read: async (resource, _params, options = {}) => {
            if (resource === 'token') return { market: {} };
            if (resource === 'home') {
                const limit = Number(options.query?.limit ?? 10);
                return initialHome(limit);
            }
            const rows = rowsFor(resource);
            const limit = Number(options.query?.limit ?? 10);
            if (resource === 'blocks' && options.query?.before !== undefined) {
                return {
                    data: rows.filter(({ block_index: height }) => (
                        Number(height) < Number(options.query.before)
                    )).slice(0, limit),
                    total: rows.length,
                };
            }
            if (resource === 'blocks' && options.query?.after !== undefined) {
                const newer = rows.filter(({ block_index: height }) => (
                    Number(height) > Number(options.query.after)
                ));
                return { data: newer.slice(-limit), total: rows.length };
            }
            const page = Number(options.query?.page ?? 1);
            return {
                data: rows.slice((page - 1) * limit, page * limit),
                total: rows.length,
            };
        },
    };
}

function cardFor(name) {
    return screen.getByRole('heading', { name }).closest('section');
}

function rowIndexes(name) {
    return within(screen.getByRole('list', { name }))
        .getAllByRole('listitem')
        .map((row) => {
            if (name === 'Latest Blocks') {
                return within(row).getByRole('link', { name: /^\d+$/ }).textContent;
            }
            return within(row).getByRole('link', { name: /^View action / })
                .getAttribute('aria-label').replace('View action ', '');
        });
}

afterEach(() => {
    cleanup();
    localStorage.clear();
});

describe('home paging arithmetic', () => {
    it('orders the operator example strictly by newest timestamp', () => {
        const rows = newestBlocksAcross([
            {
                coin: 'BTC',
                rows: [
                    { block_index: 12, timestamp: 100 },
                    { block_index: 11, timestamp: 110 },
                    { block_index: 10, timestamp: 81 },
                ],
            },
            {
                coin: 'DOGE',
                rows: [
                    { block_index: 22, timestamp: 119 },
                    { block_index: 21, timestamp: 113 },
                ],
            },
            { coin: 'LTC', rows: [{ block_index: 31, timestamp: 116 }] },
        ], 6);

        expect(rows.map(({ coin, block_index: height }) => `${coin}:${height}`)).toEqual([
            'DOGE:22',
            'LTC:31',
            'DOGE:21',
            'BTC:11',
            'BTC:12',
            'BTC:10',
        ]);
    });

    it('covers an unaligned window with no more than two API pages', () => {
        expect(windowPlan(40, 25, 100)).toEqual({
            count: 25,
            pages: [2, 3],
            sliceStart: 15,
        });
    });

    it('plans the partial last action page from each chain tail', () => {
        expect(actionWindowPlan([5, 2, 4], 4, 'last')).toEqual({
            count: 3,
            ends: [5, 2, 4],
            keep: 'oldest',
            starts: [2, 0, 1],
        });
    });

    it('walks ten pages forward and back at very different chain speeds', async () => {
        const lists = [
            chainList('TBTC', 80, timedRows(600), { key: 'block_index' }),
            chainList('TDOGE', 400, timedRows(60), { key: 'block_index' }),
            chainList('TLTC', 160, timedRows(150), { key: 'block_index' }),
            chainList('EMPTY', 0, timedRows(1), { key: 'block_index' }),
        ];
        const api = fakeListApi(lists);
        const chains = lists.map(({ coin, total }) => ({
            blocks: [],
            blocksTotal: total,
            coin,
        }));
        const expected = mergedList(lists);
        const pages = [];
        let result = await loadHomeBlocksPage(
            { read: api.read }, chains, 'first', [0, 0, 0, 0], [], 10,
        );
        pages.push(result);
        for (let page = 2; page <= 11; page += 1) {
            result = await loadHomeBlocksPage(
                { read: api.read }, chains, 'next', result.offsets, result.rows, 10, result,
            );
            pages.push(result);
        }

        expect(pages.flatMap(({ rows }) => rows.map(({ id }) => id)))
            .toEqual(expected.slice(0, 110));
        for (let page = 9; page >= 0; page -= 1) {
            result = await loadHomeBlocksPage(
                { read: api.read }, chains, 'previous', result.offsets, result.rows, 10, result,
            );
            expect(result.rows.map(({ id }) => id))
                .toEqual(pages[page].rows.map(({ id }) => id));
        }
        expect(api.reads.filter(({ coin }) => coin === 'EMPTY')).toHaveLength(0);
    });

    it('uses fixed coin then height tie breaks', () => {
        const rows = newestBlocksAcross([
            { coin: 'TLTC', rows: [{ block_index: 9, timestamp: 100 }] },
            { coin: 'TBTC', rows: [{ block_index: 7, timestamp: 100 }] },
            { coin: 'TDOGE', rows: [{ block_index: 8, timestamp: 100 }] },
        ]);
        expect(rows.map(({ coin }) => coin)).toEqual(['TBTC', 'TDOGE', 'TLTC']);
    });

    it('loads Last and First with one block request per nonempty coin', async () => {
        const lists = [
            chainList('TBTC', 5, timedRows(600), { key: 'block_index' }),
            chainList('TDOGE', 12, timedRows(60), { key: 'block_index' }),
            chainList('TLTC', 7, timedRows(150), { key: 'block_index' }),
        ];
        const expected = newestBlocksAcross(lists.map((list) => ({
            coin: list.coin,
            rows: Array.from({ length: list.total }, (_, index) => list.rowAt(index)),
        })));
        const api = fakeListApi(lists);
        const chains = lists.map(({ coin, total }) => ({ blocks: [], blocksTotal: total, coin }));
        const last = await loadHomeBlocksPage(
            { read: api.read }, chains, 'last', [0, 0, 0], [], 10,
        );
        const first = await loadHomeBlocksPage(
            { read: api.read }, chains, 'first', last.offsets, last.rows, 10, last,
        );

        expect(last.rows.map(({ id }) => id)).toEqual(expected.slice(-4).map(({ id }) => id));
        expect(first.rows.map(({ id }) => id)).toEqual(expected.slice(0, 10).map(({ id }) => id));
        expect(api.reads).toHaveLength(6);
    });

    it('does not repeat or skip snapshot rows when a new block arrives on page 2', async () => {
        let inserted = false;
        let btc;
        btc = chainList('TBTC', 50, (index) => ({
            block_index: (inserted ? 101 : 100) - index,
            timestamp: 2_000_000_000 - (inserted ? Math.max(0, index - 1) : index) * 300
                + (inserted && index === 0 ? 100 : 0),
        }), { key: 'block_index' });
        const lists = [
            btc,
            chainList('TDOGE', 200, timedRows(60), { key: 'block_index' }),
            chainList('TLTC', 100, timedRows(150), { key: 'block_index' }),
        ];
        const chains = lists.map(({ coin, total }) => ({ blocks: [], blocksTotal: total, coin }));
        const expected = newestBlocksAcross(lists.map((list) => ({
            coin: list.coin,
            rows: Array.from({ length: list.total }, (_, index) => list.rowAt(index)),
        })), 30).map(({ coin, block_index: height }) => `${coin}:${height}`);
        const api = fakeListApi(lists);
        const first = await loadHomeBlocksPage(
            { read: api.read }, chains, 'first', [0, 0, 0], [], 10,
        );
        const second = await loadHomeBlocksPage(
            { read: api.read }, chains, 'next', first.offsets, first.rows, 10, first,
        );
        inserted = true;
        btc.total += 1;
        const third = await loadHomeBlocksPage(
            { read: api.read }, chains, 'next', second.offsets, second.rows, 10, second,
        );
        const backToSecond = await loadHomeBlocksPage(
            { read: api.read }, chains, 'previous', third.offsets, third.rows, 10, third,
        );
        const backToFirst = await loadHomeBlocksPage(
            { read: api.read }, chains, 'previous', backToSecond.offsets,
            backToSecond.rows, 10, backToSecond,
        );

        expect([first, second, third].flatMap(({ rows }) => rows)
            .map(({ coin, block_index: height }) => `${coin}:${height}`)).toEqual(expected);
        expect(backToSecond.rows.map(({ coin, block_index: height }) => `${coin}:${height}`))
            .toEqual(second.rows.map(({ coin, block_index: height }) => `${coin}:${height}`));
        expect(backToFirst.rows.map(({ coin, block_index: height }) => `${coin}:${height}`))
            .toEqual(first.rows.map(({ coin, block_index: height }) => `${coin}:${height}`));
        expect(api.reads.some(({ query }) => query.before !== undefined)).toBe(true);
        expect(api.reads.some(({ query }) => query.after !== undefined)).toBe(true);
    });

    it('isolates one failed coin and leaves the other block lists available', async () => {
        const client = {
            read: async (resource, { COIN }) => {
                if (resource === 'token') return { market: {} };
                if (resource !== 'home') throw new Error(`Unexpected resource: ${resource}`);
                if (COIN === 'TDOGE') throw new Error('coin unavailable');
                return {
                    ...initialHome(10),
                    blocks: {
                        data: [{ block_index: COIN === 'TBTC' ? 2 : 3, timestamp: 100 }],
                        total: 1,
                    },
                };
            },
        };

        const result = await loadHome(client, 'testnet');
        expect(result.chains.map(({ coin, ok }) => [coin, ok])).toEqual([
            ['TBTC', true],
            ['TDOGE', false],
            ['TLTC', true],
        ]);
        expect(newestBlocksAcross(result.chains.filter(({ ok }) => ok).map((chain) => ({
            coin: chain.coin,
            rows: chain.blocks,
        }))).map(({ coin }) => coin)).toEqual(['TBTC', 'TLTC']);
    });

    it('reads the multi-chain action tail and walks away from it by cursor-safe windows', async () => {
        const totals = [150601, 120003, 100005];
        const coins = ['TBTC', 'TDOGE', 'TLTC'];
        const lists = coins.map((coin, chain) => chainList(
            coin,
            totals[chain],
            (index) => ({
                action: 'SEND',
                action_index: totals[chain] - index,
                details: { source: `${coin}-source` },
                source: `${coin}-source`,
                timestamp: totals[chain] - index,
            }),
            { key: 'action_index' },
        ));
        const api = fakeListApi(lists);
        const client = { read: api.read };
        const chains = coins.map((coin, index) => ({
            actionsTotal: totals[index],
            coin,
            latest: [],
        }));

        const last = await loadHomeActionsPage(client, chains, 'last', [0, 0, 0], [], 10);
        const previous = await loadHomeActionsPage(
            client,
            chains,
            'previous',
            last.offsets,
            last.rows,
            10,
        );
        const next = await loadHomeActionsPage(
            client,
            chains,
            'next',
            previous.offsets,
            previous.rows,
            10,
        );

        expect(last.rows).toHaveLength(9);
        expect(previous.rows).toHaveLength(10);
        expect(next.rows.map(({ id }) => id)).toEqual(last.rows.map(({ id }) => id));
        expect(api.reads.some(({ query }) => query.sortorder === 'asc')).toBe(true);
        expect(api.reads.every(({ query }) => (
            ((query.page ?? 1) - 1) * query.limit <= 100000
        ))).toBe(true);
    });
});

describe('home card paging', () => {
    it('renders paired pagers and a single header link without result counts', async () => {
        localStorage.setItem('xchain-explorer.pref.chain', 'BTC');
        localStorage.setItem('xchain-explorer.pref.rows', '10');
        render(<HomePage network="testnet" client={pagingClient()} />);

        await screen.findByRole('heading', { name: 'Latest Blocks' });
        for (const { heading, label, href } of [
            { heading: 'Latest Blocks', label: 'View all blocks', href: '/TBTC/blocks' },
            { heading: 'Latest Actions', label: 'View all actions', href: '/TBTC/actions' },
        ]) {
            const card = within(cardFor(heading));
            expect(card.getAllByRole('group', { name: 'List pages' })).toHaveLength(2);
            expect(card.queryByText(/\d+ results?/)).toBeNull();

            const links = card.getAllByRole('link', { name: label });
            expect(links).toHaveLength(1);
            expect(links[0].classList).toContain(partStyles.viewButton);
            expect(links[0].getAttribute('href')).toBe(href);
            expect(links[0].textContent).toBe('View all');
            expect(card.queryByText(label)).toBeNull();
        }
    });

    it('returns blocks to page 1 after Next and Previous', async () => {
        localStorage.setItem('xchain-explorer.pref.chain', 'BTC');
        localStorage.setItem('xchain-explorer.pref.rows', '10');
        render(<HomePage network="testnet" client={pagingClient()} />);

        await screen.findByRole('heading', { name: 'Latest Blocks' });
        expect(rowIndexes('Latest Blocks').slice(0, 2)).toEqual(['51', '50']);
        fireEvent.click(
            within(cardFor('Latest Blocks')).getAllByRole('button', { name: 'Next' })[0],
        );
        expect(await within(cardFor('Latest Blocks')).findAllByText('Page 2 of 6'))
            .toHaveLength(2);
        expect(rowIndexes('Latest Blocks').slice(0, 2)).toEqual(['41', '40']);

        fireEvent.click(
            within(cardFor('Latest Blocks')).getAllByRole('button', { name: 'Previous' })[0],
        );
        expect(await within(cardFor('Latest Blocks')).findAllByText('Page 1 of 6'))
            .toHaveLength(2);
        expect(rowIndexes('Latest Blocks').slice(0, 2)).toEqual(['51', '50']);
    });

    it('scrolls the card to its top after the bottom pager changes the page', async () => {
        localStorage.setItem('xchain-explorer.pref.chain', 'BTC');
        localStorage.setItem('xchain-explorer.pref.rows', '10');
        render(<HomePage network="testnet" client={pagingClient()} />);

        const heading = await screen.findByRole('heading', { name: 'Latest Blocks' });
        const card = heading.closest('section');
        card.scrollIntoView = vi.fn();
        const pagers = within(card).getAllByRole('group', { name: 'List pages' });

        fireEvent.click(within(pagers[1]).getByRole('button', { name: 'Next' }));

        expect(card.scrollIntoView).not.toHaveBeenCalled();
        expect(await within(card).findAllByText('Page 2 of 6')).toHaveLength(2);
        expect(card.scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    });

    it('shows the oldest action row on Last', async () => {
        localStorage.setItem('xchain-explorer.pref.chain', 'BTC');
        localStorage.setItem('xchain-explorer.pref.rows', '10');
        render(<HomePage network="testnet" client={pagingClient()} />);

        await screen.findByRole('heading', { name: 'Latest Actions' });
        fireEvent.click(
            within(cardFor('Latest Actions')).getAllByRole('button', { name: 'Last' })[0],
        );
        await waitFor(() => {
            expect(within(cardFor('Latest Actions')).getAllByText('Page 6 of 6'))
                .toHaveLength(2);
            expect(rowIndexes('Latest Actions')).toEqual(['1']);
        });
    });
});
