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

import { describe, expect, it, vi } from 'vitest';

import endpoints from '../../src/api/endpoints.json';
import {
    NETWORK_CACHE_MS,
    TAB_COUNT_CACHE_MS,
    createApiClient,
} from '../../src/api/client.js';

function response(status, body, headers = {}) {
    return {
        status,
        ok: status >= 200 && status < 300,
        headers: new Headers(headers),
        json: vi.fn().mockResolvedValue(body),
    };
}

function setup(fetch, now = () => 0) {
    const sleep = vi.fn().mockResolvedValue(undefined);
    return { client: createApiClient({ fetch, sleep, now }), sleep };
}

describe('API client', () => {
    it('contains every fixed request-plan endpoint and both exceptions', () => {
        expect(endpoints).toMatchObject({
            network: expect.any(String),
            blocks: expect.any(String),
            token: expect.any(String),
            address: expect.any(String),
            transaction: expect.any(String),
            typedSearch: expect.any(String),
            fileRaw: expect.any(String),
            exceptions: { icon: expect.any(String), relay: expect.any(String) },
        });
        expect(Object.keys(endpoints).filter((name) => name.startsWith('token'))).toHaveLength(24);
        expect(Object.keys(endpoints).filter((name) => name.startsWith('address'))).toHaveLength(34);
    });

    it('refuses a coin traversal and encodes a tick traversal', async () => {
        const fetch = vi.fn();
        const { client } = setup(fetch);

        await expect(client.read('token', { COIN: '../x', QUERY: 'SAFE' }))
            .rejects.toBeInstanceOf(RangeError);
        expect(client.url('tokenMarkets', { COIN: 'TBTC', TICK: '../x' }))
            .toBe('/TBTC/api/markets/..%2Fx');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('retries once after Retry-After and clamps the delay', async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(response(503, { busy: true }, { 'Retry-After': '20' }))
            .mockResolvedValueOnce(response(200, { ready: true }));
        const { client, sleep } = setup(fetch);

        await expect(client.read('network', { COIN: 'TBTC' }))
            .resolves.toEqual({ ready: true });
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(sleep).toHaveBeenCalledWith(10_000);
    });

    it('deduplicates identical in-flight reads', async () => {
        let answer;
        const fetch = vi.fn(() => new Promise((resolve) => { answer = resolve; }));
        const { client } = setup(fetch);
        const params = { COIN: 'TBTC', QUERY: 'XCHAIN' };

        const first = client.read('token', params);
        const second = client.read('token', params);
        answer(response(200, { tick: 'XCHAIN' }));

        await expect(Promise.all([first, second])).resolves.toEqual([
            { tick: 'XCHAIN' },
            { tick: 'XCHAIN' },
        ]);
        expect(fetch).toHaveBeenCalledOnce();
    });

    it('expires the thirty-second network cache', async () => {
        let clock = 0;
        const fetch = vi.fn()
            .mockResolvedValueOnce(response(200, { block: 1 }))
            .mockResolvedValueOnce(response(200, { block: 2 }));
        const { client } = setup(fetch, () => clock);

        await expect(client.read('network', { COIN: 'TBTC' })).resolves.toEqual({ block: 1 });
        clock = NETWORK_CACHE_MS - 1;
        await expect(client.readNetwork('TBTC')).resolves.toEqual({ block: 1 });
        clock = NETWORK_CACHE_MS;
        await expect(client.read('network', { COIN: 'TBTC' })).resolves.toEqual({ block: 2 });
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('caches tab counts for sixty seconds per subject', async () => {
        let clock = 0;
        const fetch = vi.fn()
            .mockResolvedValueOnce(response(200, { total: 4 }))
            .mockResolvedValueOnce(response(200, { total: 5 }));
        const { client } = setup(fetch, () => clock);
        const params = { COIN: 'TBTC', QUERY: 'XCHAIN' };

        await client.readCount('tokenHistory', params);
        clock = TAB_COUNT_CACHE_MS - 1;
        await client.readCount('tokenHistory', params);
        clock = TAB_COUNT_CACHE_MS;
        await client.readCount('tokenHistory', params);

        expect(fetch).toHaveBeenCalledTimes(2);
        expect(fetch.mock.calls[0][0]).toBe('/TBTC/api/history/XCHAIN/token?limit=1');
    });
});
