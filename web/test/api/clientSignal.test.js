// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it, vi } from 'vitest';

import { createApiClient } from '../../src/api/client.js';

// Holds every request until its signal ends it or the test answers it.
function setup() {
    const requests = [];
    const fetch = vi.fn((target, { signal }) => new Promise((resolve, reject) => {
        const answer = (body, status = 200) => resolve({
            status, ok: status < 300, headers: new Headers(), json: async () => body,
        });
        requests.push({ signal, answer });
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }));
    let wake;
    const sleep = () => new Promise((resolve) => { wake = resolve; });
    return { client: createApiClient({ fetch, sleep }), requests, fetch, wake: () => wake() };
}

const read = (client, signal) => client.read('address', { COIN: 'BTC', QUERY: 'a' }, { signal });

describe('a read with a signal', () => {
    it('ends its request when it is left', async () => {
        const { client, requests, fetch } = setup();
        const end = new AbortController();
        const answer = read(client, end.signal);
        end.abort();
        await expect(answer).rejects.toBe(end.signal.reason);
        expect(requests[0].signal.aborted).toBe(true);
        const next = read(client, new AbortController().signal);
        expect(fetch).toHaveBeenCalledTimes(2);
        requests[1].answer({ found: 1 });
        expect(await next).toEqual({ found: 1 });
    });

    it.each([['without a signal', undefined], ['with its own', new AbortController().signal]])(
        'leaves the request to another reader %s', async (name, signal) => {
            const { client, requests, fetch } = setup();
            const end = new AbortController();
            const left = read(client, end.signal);
            const stays = read(client, signal);
            expect(fetch).toHaveBeenCalledTimes(1);
            end.abort();
            await expect(left).rejects.toBe(end.signal.reason);
            expect(requests[0].signal.aborted).toBe(false);
            requests[0].answer({ found: 1 });
            expect(await stays).toEqual({ found: 1 });
        },
    );

    it('starts nothing once it is over', async () => {
        const { client, fetch } = setup();
        const signal = AbortSignal.abort();
        await expect(read(client, signal)).rejects.toBe(signal.reason);
        expect(fetch).not.toHaveBeenCalled();
    });

    it('does not ask a second time after it was left', async () => {
        const { client, requests, fetch, wake } = setup();
        const end = new AbortController();
        const answer = read(client, end.signal);
        requests[0].answer({}, 503);
        await new Promise((resolve) => { setTimeout(resolve, 0); });
        end.abort();
        await expect(answer).rejects.toBe(end.signal.reason);
        wake();
        await new Promise((resolve) => { setTimeout(resolve, 0); });
        expect(fetch).toHaveBeenCalledTimes(1);
    });
});
