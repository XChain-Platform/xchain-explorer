// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it, vi } from 'vitest';

import { createClient } from '../../src/api/client.js';

const coins = new Set([
    'BTC', 'DOGE', 'LTC',
    'TBTC', 'TDOGE', 'TLTC',
    'RBTC', 'RDOGE', 'RLTC',
]);
const templates = { token: '/{COIN}/api/token/{QUERY}' };

function response(status, body, headers = {}) {
    return {
        status,
        ok: status >= 200 && status < 300,
        headers: new Headers(headers),
        json: vi.fn().mockResolvedValue(body),
    };
}

function setup(fetch = vi.fn(), options = {}) {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const now = options.now || vi.fn(() => 0);
    const client = createClient({
        templates,
        isCoin: (value) => coins.has(value),
        fetch,
        sleep,
        now,
    });
    return { client, fetch, sleep, now };
}

describe('createClient', () => {
    it('refuses an invalid coin before fetching', async () => {
        const { client, fetch } = setup();

        await expect(client.read('token', { COIN: '../x', QUERY: 'TICK' }))
            .rejects.toBeInstanceOf(RangeError);
        expect(fetch).not.toHaveBeenCalled();
    });

    it('encodes non-coin parameters', () => {
        const { client } = setup();

        expect(client.url('token', { COIN: 'TBTC', QUERY: '../x' }))
            .toBe('/TBTC/api/token/..%2Fx');
    });

    it('appends query parameters', () => {
        const { client } = setup();

        expect(client.url('token', { COIN: 'TBTC', QUERY: 'TICK' }, { limit: 25 }))
            .toBe('/TBTC/api/token/TICK?limit=25');
    });

    it('refuses unknown templates and missing parameters', () => {
        const { client } = setup();

        expect(() => client.url('missing')).toThrow(RangeError);
        expect(() => client.url('token', { COIN: 'TBTC' })).toThrow(RangeError);
    });

    it('retries a 503 once after the Retry-After delay', async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(response(503, { error: 'busy' }, { 'Retry-After': '2' }))
            .mockResolvedValueOnce(response(200, { tick: 'OK' }));
        const { client, sleep } = setup(fetch);

        await expect(client.read('token', { COIN: 'TBTC', QUERY: 'OK' }))
            .resolves.toEqual({ tick: 'OK' });
        expect(sleep).toHaveBeenCalledOnce();
        expect(sleep).toHaveBeenCalledWith(2000);
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('clamps Retry-After to ten seconds', async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(response(503, null, { 'Retry-After': '60' }))
            .mockResolvedValueOnce(response(200, { ok: true }));
        const { client, sleep } = setup(fetch);

        await client.read('token', { COIN: 'TBTC', QUERY: 'OK' });

        expect(sleep).toHaveBeenCalledWith(10000);
    });

    it('rejects two server failures with the final status', async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(response(500, { attempt: 1 }))
            .mockResolvedValueOnce(response(500, { attempt: 2 }));
        const { client } = setup(fetch);

        const request = client.read('token', { COIN: 'TBTC', QUERY: 'FAIL' });
        await expect(request).rejects.toMatchObject({
            status: 500,
            body: { attempt: 2 },
        });
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('rejects a 404 immediately with its parsed body', async () => {
        const fetch = vi.fn().mockResolvedValue(response(404, { code: 'NOT_FOUND' }));
        const { client, sleep } = setup(fetch);

        await expect(client.read('token', { COIN: 'TBTC', QUERY: 'MISS' }))
            .rejects.toMatchObject({ status: 404, body: { code: 'NOT_FOUND' } });
        expect(fetch).toHaveBeenCalledOnce();
        expect(sleep).not.toHaveBeenCalled();
    });

    it('shares concurrent reads for the same URL', async () => {
        let resolveFetch;
        const fetch = vi.fn(() => new Promise((resolve) => {
            resolveFetch = resolve;
        }));
        const { client } = setup(fetch);
        const params = { COIN: 'TBTC', QUERY: 'SAME' };

        const first = client.read('token', params);
        const second = client.read('token', params);
        resolveFetch(response(200, { shared: true }));

        await expect(Promise.all([first, second])).resolves.toEqual([
            { shared: true },
            { shared: true },
        ]);
        expect(fetch).toHaveBeenCalledOnce();
    });

    it('uses a cached body until cacheMs expires', async () => {
        let time = 100;
        const now = vi.fn(() => time);
        const fetch = vi.fn()
            .mockResolvedValueOnce(response(200, { version: 1 }))
            .mockResolvedValueOnce(response(200, { version: 2 }));
        const { client } = setup(fetch, { now });
        const params = { COIN: 'TBTC', QUERY: 'CACHE' };

        await expect(client.read('token', params, { cacheMs: 50 }))
            .resolves.toEqual({ version: 1 });
        time = 149;
        await expect(client.read('token', params, { cacheMs: 50 }))
            .resolves.toEqual({ version: 1 });
        expect(fetch).toHaveBeenCalledOnce();

        time = 150;
        await expect(client.read('token', params, { cacheMs: 50 }))
            .resolves.toEqual({ version: 2 });
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('does not cache a rejected read', async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(response(404, { code: 'MISS' }))
            .mockResolvedValueOnce(response(200, { found: true }));
        const { client } = setup(fetch);
        const params = { COIN: 'TBTC', QUERY: 'LATER' };

        await expect(client.read('token', params, { cacheMs: 1000 })).rejects.toMatchObject({
            status: 404,
        });
        await expect(client.read('token', params, { cacheMs: 1000 }))
            .resolves.toEqual({ found: true });
        expect(fetch).toHaveBeenCalledTimes(2);
    });
});
