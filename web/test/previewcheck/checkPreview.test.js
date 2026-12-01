// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it, vi } from 'vitest';

import { checkPreview } from '../../tools/check-preview.mjs';

const BASE = 'https://preview.example';
const CSP = "default-src 'self'; object-src 'none'";

function reply(body, { status = 200, headers = {} } = {}) {
    return new Response(
        typeof body === 'string' ? body : JSON.stringify(body),
        { status, headers },
    );
}

function healthyRoutes(overrides = {}) {
    return {
        [`${BASE}/`]: () => reply(
            '<!doctype html><script src="/assets/app.123.js"></script>',
            {
                headers: {
                    'Content-Security-Policy': CSP,
                    'X-Robots-Tag': 'noindex, nofollow',
                },
            },
        ),
        [`${BASE}/assets/app.123.js`]: () => reply('export {};', {
            headers: { 'Content-Type': 'text/javascript; charset=utf-8' },
        }),
        [`${BASE}/themes/index.json`]: () => reply([{ id: 'classic' }]),
        [`${BASE}/TBTC/api/network`]: () => reply({ network: { block: 12 } }),
        ...overrides,
    };
}

function routeFetch(routes) {
    return vi.fn(async (url) => {
        const route = routes[url];
        if (!route) throw new Error(`unexpected URL: ${url}`);
        if (Array.isArray(route)) {
            const next = route.shift();
            return typeof next === 'function' ? next() : next;
        }
        return route();
    });
}

async function run(routes = healthyRoutes(), base = BASE) {
    const fetch = routeFetch(routes);
    const sleep = vi.fn(async () => {});
    const result = await checkPreview(base, { fetch, sleep, csp: CSP });
    return { result, fetch, sleep };
}

describe('checkPreview', () => {
    it('accepts a healthy preview and normalizes a trailing slash', async () => {
        const { result, fetch, sleep } = await run(healthyRoutes(), `${BASE}/`);

        expect(result).toEqual({ ok: true, failures: [] });
        expect(fetch.mock.calls.map(([url]) => url)).toEqual([
            `${BASE}/`,
            `${BASE}/assets/app.123.js`,
            `${BASE}/themes/index.json`,
            `${BASE}/TBTC/api/network`,
        ]);
        expect(sleep).not.toHaveBeenCalled();
    });

    it('rejects an index page served as every response', async () => {
        const html = '<script src="/assets/app.123.js"></script>';
        const routes = healthyRoutes();
        for (const url of Object.keys(routes)) {
            routes[url] = () => reply(html, {
                headers: {
                    'Content-Security-Policy': CSP,
                    'X-Robots-Tag': 'noindex',
                    'Content-Type': 'text/html',
                },
            });
        }

        const { result } = await run(routes);

        expect(result).toEqual({
            ok: false,
            failures: [
                'asset script content type is not javascript',
                'theme index is not a JSON array',
                'network block is not a finite number',
            ],
        });
    });

    it('rejects a policy differing by one directive', async () => {
        const routes = healthyRoutes({
            [`${BASE}/`]: () => reply('<script src="/assets/app.123.js"></script>', {
                headers: {
                    'Content-Security-Policy': `${CSP}; frame-src 'self'`,
                    'X-Robots-Tag': 'noindex',
                },
            }),
        });

        const { result } = await run(routes);

        expect(result.failures).toEqual(['content security policy mismatch']);
    });

    it('rejects a missing X-Robots-Tag header', async () => {
        const routes = healthyRoutes({
            [`${BASE}/`]: () => reply('<script src="/assets/app.123.js"></script>', {
                headers: { 'Content-Security-Policy': CSP },
            }),
        });

        const { result } = await run(routes);

        expect(result.failures).toEqual(['robots noindex missing']);
    });

    it('waits for Retry-After before retrying a 429', async () => {
        const routes = healthyRoutes({
            [`${BASE}/themes/index.json`]: [
                reply('', { status: 429, headers: { 'Retry-After': '2' } }),
                reply([]),
            ],
        });

        const { result, fetch, sleep } = await run(routes);

        expect(result).toEqual({ ok: true, failures: [] });
        expect(sleep).toHaveBeenCalledTimes(1);
        expect(sleep).toHaveBeenCalledWith(2000);
        expect(fetch.mock.calls.filter(([url]) => url.endsWith('/themes/index.json'))).toHaveLength(2);
    });

    it('fails after three retries when four responses are 429', async () => {
        const refused = () => reply('', { status: 429 });
        const routes = healthyRoutes({
            [`${BASE}/themes/index.json`]: [refused(), refused(), refused(), refused()],
        });

        const { result, fetch, sleep } = await run(routes);

        expect(result.failures).toEqual(['theme index is not a JSON array']);
        expect(fetch.mock.calls.filter(([url]) => url.endsWith('/themes/index.json'))).toHaveLength(4);
        expect(sleep).toHaveBeenCalledTimes(3);
        expect(sleep).toHaveBeenCalledWith(1000);
    });

    it('rejects a numeric string for network.block', async () => {
        const routes = healthyRoutes({
            [`${BASE}/TBTC/api/network`]: () => reply({ network: { block: '12' } }),
        });

        const { result } = await run(routes);

        expect(result.failures).toEqual(['network block is not a finite number']);
    });

    it('rejects a page with no matching asset script', async () => {
        const routes = healthyRoutes({
            [`${BASE}/`]: () => reply(
                '<script data-src="/assets/app.123.js"></script><script src="/vendor/app.js"></script>',
                {
                    headers: {
                        'Content-Security-Policy': CSP,
                        'X-Robots-Tag': 'NOINDEX',
                    },
                },
            ),
        });

        const { result } = await run(routes);

        expect(result.failures).toEqual(['asset script missing']);
    });

    it('caps Retry-After at 120 seconds', async () => {
        const routes = healthyRoutes({
            [`${BASE}/themes/index.json`]: [
                reply('', { status: 429, headers: { 'Retry-After': '900' } }),
                reply([]),
            ],
        });

        const { result, sleep } = await run(routes);

        expect(result.ok).toBe(true);
        expect(sleep).toHaveBeenCalledWith(120000);
    });

    it('turns a network error into that check failure', async () => {
        const routes = healthyRoutes({
            [`${BASE}/TBTC/api/network`]: () => {
                throw new Error('offline');
            },
        });

        const { result } = await run(routes);

        expect(result.failures).toEqual(['network block is not a finite number']);
    });
});
