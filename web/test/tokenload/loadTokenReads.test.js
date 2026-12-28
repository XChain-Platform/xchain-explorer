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

import { createApiClient } from '../../src/api/client.js';
import { loadToken, marketFor } from '../../src/pages/token/loadToken.js';
import { scaleList } from '../fixtures/scale.js';
import { createFetchCounter } from '../helpers/fetchCounter.js';
import { checkPageLoad } from '../helpers/loadCheck.js';

const token = { info: { owner: 'tdoge1owner' } };
const network = { block: 42 };
const market = {
    tick1: 'VELVETDUCK',
    tick2: 'XCHAIN',
    last_updated: '10',
};

async function runLoad(marketsBody, overrides = {}) {
    const counter = createFetchCounter((url) => {
        if (url === '/TDOGE/api/token/VELVETDUCK') {
            return overrides.token ?? { body: token };
        }
        if (url === '/TDOGE/api/network') {
            return overrides.network ?? { body: network };
        }
        if (url === '/TDOGE/api/markets/VELVETDUCK') {
            return overrides.markets ?? { body: marketsBody };
        }
        throw new Error(`Unexpected URL: ${url}`);
    });
    const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });
    const result = await loadToken(client, 'TDOGE', 'VELVETDUCK');
    return { counter, result };
}

describe('loadToken reads', () => {
    it('loads token, network, and markets for only the requested coin', async () => {
        const { counter, result } = await runLoad({ data: [market] });

        expect(counter.urls()).toEqual([
            '/TDOGE/api/token/VELVETDUCK',
            '/TDOGE/api/network',
            '/TDOGE/api/markets/VELVETDUCK',
            '/TDOGE/api/price_snapshots?limit=100',
        ]);
        expect(result).toEqual({
            miss: false,
            token,
            network,
            markets: [market],
            marketsResponse: { data: [market] },
            market,
            priceRound: null,
        });
    });

    it('keeps the request budget constant from one to fifty markets', async () => {
        const small = await runLoad(scaleList({ data: [market] }, 1));
        const large = await runLoad(scaleList({ data: [market] }, 50));

        expect(checkPageLoad({
            page: 'token',
            expected: 4,
            small: small.counter.urls(),
            large: large.counter.urls(),
        })).toEqual([]);
        expect(small.counter.urls()).toEqual(large.counter.urls());
        expect(small.result.market).toBe(marketFor(small.result.markets, 'VELVETDUCK'));
        expect(large.result.market).toBe(marketFor(large.result.markets, 'VELVETDUCK'));
    });

    it('resolves a token 404 as a detail miss', async () => {
        const counter = createFetchCounter((url) => (
            url === '/TLTC/api/token/XCHAIN'
                ? { status: 404, body: { error: 'not found' } }
                : { body: url.endsWith('/network') ? network : { data: [] } }
        ));
        const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });

        await expect(loadToken(client, 'TLTC', 'XCHAIN')).resolves.toEqual({ miss: true });
    });

    it('resolves a token body without an owner as a detail miss', async () => {
        const { result } = await runLoad(
            { data: [market] },
            { token: { body: { info: { owner: null } } } },
        );

        expect(result).toEqual({ miss: true });
    });

    it('tolerates a missing markets response', async () => {
        const { result } = await runLoad(
            { data: [market] },
            { markets: { status: 404, body: { error: 'not found' } } },
        );

        expect(result).toEqual({
            miss: false,
            token,
            network,
            markets: [],
            marketsResponse: { data: [], total: 0 },
            market: null,
            priceRound: null,
        });
    });

    it('rejects after the token read answers 500 twice', async () => {
        const counter = createFetchCounter((url) => (
            url === '/TDOGE/api/token/VELVETDUCK'
                ? { status: 500, body: { error: 'failed' } }
                : { body: url.endsWith('/network') ? network : { data: [market] } }
        ));
        const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });

        await expect(loadToken(client, 'TDOGE', 'VELVETDUCK')).rejects.toMatchObject({ status: 500 });
        expect(counter.urls().filter((url) => url === '/TDOGE/api/token/VELVETDUCK')).toHaveLength(2);
    });
});
