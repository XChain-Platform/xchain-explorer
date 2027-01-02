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

import { afterEach, describe, expect, it } from 'vitest';

import { createApiClient } from '../../src/api/client.js';
import { loadHome, newestAcross } from '../../src/pages/home/loadHome.js';
import { createFetchCounter } from '../helpers/fetchCounter.js';
import { checkPageLoad } from '../helpers/loadCheck.js';

const COINS = ['TBTC', 'TDOGE', 'TLTC'];
const HEIGHTS = Object.freeze({ TBTC: 1000, TDOGE: 2000, TLTC: 3000 });
const ACTIONS = Object.freeze({ TBTC: 3000, TDOGE: 2000, TLTC: 1000 });

function coinFrom(url) {
    return COINS.find((coin) => url.startsWith(`/${coin}/`));
}

function requestedLimit(url) {
    return Number(new URL(url, 'https://example.test').searchParams.get('limit'));
}

function responseBody(url) {
    const coin = coinFrom(url);
    const limit = requestedLimit(url);
    if (url.includes('/api/home?')) {
        return {
            network: { totals: { tokens: 1 } },
            actionsTotal: ACTIONS[coin],
            blocks: {
                total: HEIGHTS[coin] + 1,
                data: Array.from({ length: limit }, (_, offset) => ({
                    actions: { SEND: offset + 1 },
                    block_index: String(HEIGHTS[coin] - offset),
                    timestamp: String(9_000_000 + HEIGHTS[coin] + offset),
                })).reverse(),
            },
            history: {
                total: ACTIONS[coin],
                data: Array.from({ length: limit }, (_, offset) => ({
                    action: 'SEND',
                    action_index: String(ACTIONS[coin] - offset),
                    details: {
                        amount: String(offset + 1),
                        destination: `destination-${coin}`,
                        source: `sender-${coin}-${offset}`,
                    },
                    tick: 'XCHAIN',
                })),
            },
        };
    }
    if (url.endsWith('/api/network')) return { totals: { tokens: 1 } };
    if (url.includes('/api/blocks?')) {
        return {
            data: Array.from({ length: limit }, (_, offset) => ({
                actions: { SEND: offset + 1 },
                block_index: String(HEIGHTS[coin] - offset),
                timestamp: String(9_000_000 + HEIGHTS[coin] + offset),
            })).reverse(),
        };
    }
    if (url.includes('/api/history?')) {
        return {
            data: Array.from({ length: limit }, (_, offset) => ({
                action: 'SEND',
                action_index: String(ACTIONS[coin] - offset),
                details: { amount: String(offset + 1), destination: `destination-${coin}` },
                tick: 'XCHAIN',
            })),
        };
    }
    if (url.includes('/api/actions?')) {
        return {
            total: ACTIONS[coin],
            data: Array.from({ length: limit }, (_, offset) => ({
                action_index: String(ACTIONS[coin] - offset),
                source: `sender-${coin}-${offset}`,
            })),
        };
    }
    if (url.includes('/api/pending?')) return { data: [], total: 0 };
    if (url.includes('/api/token/')) return { market: {} };
    throw new Error(`Unexpected URL: ${url}`);
}

async function run(rows) {
    localStorage.setItem('xchain-explorer.pref.rows', String(rows));
    const counter = createFetchCounter((url) => ({ body: responseBody(url) }));
    const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });
    const result = await loadHome(client, 'testnet');
    const blocks = newestAcross(result.chains.map((chain) => ({
        coin: chain.coin,
        rows: chain.blocks,
    })));
    const actions = newestAcross(result.chains.map((chain) => ({
        coin: chain.coin,
        rows: chain.latest,
    })));
    return { actions, blocks, counter, result };
}

afterEach(() => localStorage.clear());

describe('home latest data', () => {
    it.each([10, 100])('uses the %i-row preference without losing a chain', async (rows) => {
        const { blocks, counter } = await run(rows);

        expect(blocks).toHaveLength(rows);
        expect(new Set(blocks.map(({ coin }) => coin))).toEqual(new Set(COINS));
        expect(blocks.slice(0, 6).map(({ coin }) => coin)).toEqual([
            'TBTC', 'TDOGE', 'TLTC', 'TBTC', 'TDOGE', 'TLTC',
        ]);
        expect(blocks[0].actions).toEqual({ SEND: 1 });
        expect(counter.urls().filter((url) => url.includes('/api/home?'))
            .every((url) => new URL(url, 'https://explorer.invalid')
                .searchParams.get('limit') === String(rows))).toBe(true);
    });

    it('interleaves actions by chain and attaches the sender', async () => {
        const { actions } = await run(10);

        expect(actions).toHaveLength(10);
        expect(actions.slice(0, 3).map(({ action_index }) => action_index))
            .toEqual(['3000', '2000', '1000']);
        expect(actions[0]).toMatchObject({
            amount: '1',
            coin: 'TBTC',
            destination: 'destination-TBTC',
            source: 'sender-TBTC-0',
        });
    });

    it('keeps the fixed read count at 10 and 100 rows', async () => {
        const small = await run(10);
        const large = await run(100);

        expect(checkPageLoad({
            page: 'Home latest',
            expected: 8,
            small: small.counter.urls(),
            large: large.counter.urls(),
        })).toEqual([]);
        expect(small.counter.urls().some((url) => /api\/(sends|mints|issues)/.test(url)))
            .toBe(false);
        expect(large.counter.urls().some((url) => /api\/(sends|mints|issues)/.test(url)))
            .toBe(false);
    });
});
