// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it, vi } from 'vitest';

import { PREFETCH_TTL_MS, createApiClient } from '../../src/api/client.js';

function setup() {
    let clock = 1000;
    let served = 0;
    const fetch = vi.fn(async () => {
        served += 1;
        return {
            status: 200,
            ok: true,
            headers: new Headers(),
            json: vi.fn().mockResolvedValue({ served }),
        };
    });
    const client = createApiClient({ fetch, sleep: async () => {}, now: () => clock });
    return { client, fetch, advance: (ms) => { clock += ms; } };
}

describe('API client boot prefetch window', () => {
    it('hands a settled boot read to the page inside the window', async () => {
        const { client, fetch, advance } = setup();
        await client.prefetch('blocks', { COIN: 'TBTC' });
        advance(PREFETCH_TTL_MS - 1);
        await expect(client.read('blocks', { COIN: 'TBTC' })).resolves.toEqual({ served: 1 });
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('never answers a later visit with an unconsumed boot read', async () => {
        const { client, fetch, advance } = setup();
        await client.prefetch('blocks', { COIN: 'TBTC' });
        advance(PREFETCH_TTL_MS + 1);
        await expect(client.read('blocks', { COIN: 'TBTC' })).resolves.toEqual({ served: 2 });
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('fills the cache when a cached read takes the boot result', async () => {
        const { client, fetch } = setup();
        await client.prefetch('network', { COIN: 'TBTC' });
        await expect(client.readNetwork('TBTC')).resolves.toEqual({ served: 1 });
        await Promise.resolve();
        await expect(client.readNetwork('TBTC')).resolves.toEqual({ served: 1 });
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('still joins a boot read that is in flight however long it takes', async () => {
        const { client, fetch, advance } = setup();
        const boot = client.prefetch('blocks', { COIN: 'TBTC' });
        advance(PREFETCH_TTL_MS * 3);
        const page = client.read('blocks', { COIN: 'TBTC' });
        await expect(page).resolves.toEqual({ served: 1 });
        await boot;
        expect(fetch).toHaveBeenCalledTimes(1);
    });
});
