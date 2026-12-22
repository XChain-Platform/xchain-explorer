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
    loadHomeBlocksPage,
} from '../../src/lists/multiChain.js';
import {
    actionWindowPlan,
    blockPagePlan,
    interleaveOffsets,
    windowPlan,
} from '../../src/pages/home/homePaging.js';
import partStyles from '../../src/parts/parts.module.css';
import { chainList, fakeListApi } from '../lists/fakeListApi.js';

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
    it('finds offsets and sequence for uneven totals after a chain runs out', () => {
        expect(interleaveOffsets([5, 2, 4], 4)).toEqual([2, 1, 1]);
        expect(blockPagePlan([5, 2, 4], 2, 4)).toMatchObject({
            count: 4,
            offsets: [2, 1, 1],
            pages: 3,
            sequence: [1, 2, 0, 2],
        });
        expect(blockPagePlan([5, 2, 4], 3, 4)).toMatchObject({
            count: 3,
            offsets: [3, 2, 3],
            sequence: [0, 2, 0],
        });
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

    it('reads First, Previous, Next and Last without a page past the API cap', async () => {
        const totals = [250051, 250023, 250005];
        const coins = ['TBTC', 'TDOGE', 'TLTC'];
        const lists = coins.map((coin, chain) => chainList(
            coin,
            totals[chain],
            (index) => ({ block_index: totals[chain] - index, timestamp: totals[chain] - index }),
            { key: 'block_index' },
        ));
        const api = fakeListApi(lists);
        const client = { read: api.read };
        const chains = coins.map((coin, index) => ({
            blocks: [],
            blocksTotal: totals[index],
            coin,
        }));

        const first = await loadHomeBlocksPage(client, chains, 1, 10);
        const pages = blockPagePlan(totals, Number.MAX_SAFE_INTEGER, 10).pages;
        const last = await loadHomeBlocksPage(client, chains, pages, 10, first);
        const previous = await loadHomeBlocksPage(client, chains, pages - 1, 10, last);
        const next = await loadHomeBlocksPage(client, chains, pages, 10, previous);

        expect(first.page).toBe(1);
        expect(last.page).toBe(pages);
        expect(previous.page).toBe(pages - 1);
        expect(next.rows.map(({ id }) => id)).toEqual(last.rows.map(({ id }) => id));
        expect(api.reads.some(({ query }) => query.sortorder === 'asc')).toBe(true);
        expect(api.reads.every(({ query }) => (
            ((query.page ?? 1) - 1) * query.limit <= 100000
        ))).toBe(true);
    });

    it('uses per-chain keys to cross the unreachable middle of the block lists', async () => {
        const totals = [250051, 250023, 250005];
        const coins = ['TBTC', 'TDOGE', 'TLTC'];
        const lists = coins.map((coin, chain) => chainList(
            coin,
            totals[chain],
            (index) => ({ block_index: totals[chain] - index, timestamp: totals[chain] - index }),
            { key: 'block_index' },
        ));
        const api = fakeListApi(lists);
        const chains = coins.map((coin, index) => ({
            blocks: [],
            blocksTotal: totals[index],
            coin,
        }));
        const targetPage = 36002;
        const previous = blockPagePlan(totals, targetPage - 1, 10);
        const cursor = {
            keys: previous.offsets.map((start, chain) => Object.fromEntries(
                Array.from({ length: 10 }, (_, index) => [
                    start + index,
                    totals[chain] - start - index,
                ]),
            )),
        };

        const result = await loadHomeBlocksPage(
            { read: api.read },
            chains,
            targetPage,
            10,
            cursor,
        );

        expect(result.page).toBe(targetPage);
        expect(result.rows).toHaveLength(10);
        expect(api.reads.every(({ query }) => query.page === undefined)).toBe(true);
        expect(api.reads.every(({ query }) => (
            query.before !== undefined || query.after !== undefined
        ))).toBe(true);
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
