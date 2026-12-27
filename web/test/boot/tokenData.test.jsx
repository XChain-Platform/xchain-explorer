// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { createApiClient } from '../../src/api/client.js';
import { TokenPage } from '../../src/pages/token/TokenPage.jsx';
import { startTokenData } from '../../src/shell/bootData/token.js';
import { createFetchCounter } from '../helpers/fetchCounter.js';

const ROUTE = Object.freeze({
    kind: 'page', page: 'token', coin: 'TDOGE', network: 'testnet', id: 'BOOT',
});
const URLS = Object.freeze({
    token: '/TDOGE/api/token/BOOT',
    network: '/TDOGE/api/network',
    markets: '/TDOGE/api/markets/BOOT',
    counts: '/TDOGE/api/counts/token/BOOT',
    prices: '/TDOGE/api/price_snapshots?limit=100',
});

function answer(url) {
    if (url === URLS.token) {
        return { body: { info: { coin: 'TDOGE', tick: 'BOOT', owner: 'tdoge1owner' } } };
    }
    if (url === URLS.network) return { body: { coin: { name: 'Dogecoin' } } };
    if (url === URLS.markets) return { body: { total: 0, data: [] } };
    if (url === URLS.prices) return { body: { data: [] } };
    if (url === URLS.counts) {
        return { body: [{ history: 0, holders: 0, mints: 0, sends: 0, issues: 0 }] };
    }
    throw new Error(`Unexpected URL: ${url}`);
}

function testClient(respond = answer) {
    const counter = createFetchCounter(respond);
    const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });
    return { client, counter };
}

async function mount(client) {
    render(<TokenPage coin="TDOGE" id="BOOT" client={client} tis={null} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'BOOT' })).toBeTruthy();
}

afterEach(cleanup);

describe('token boot data', () => {
    it('starts every route-known read before mount', async () => {
        const { client, counter } = testClient();

        const plan = startTokenData(client, ROUTE, localStorage);

        expect(counter.urls()).toEqual(Object.values(URLS));
        await expect(plan).resolves.toHaveLength(5);
    });

    it('hands all boot reads to TokenPage without another fetch', async () => {
        const plain = testClient();
        await mount(plain.client);
        const plainUrls = plain.counter.urls();
        cleanup();

        const booted = testClient();
        await startTokenData(booted.client, ROUTE, localStorage);
        const bootUrls = booted.counter.urls();
        await mount(booted.client);

        expect(booted.counter.urls()).toEqual(bootUrls);
        expect(bootUrls).toHaveLength(new Set(plainUrls).size);
        expect(new Set(bootUrls)).toEqual(new Set(plainUrls));
    });

    it('lets the page retry a rejected token boot read', async () => {
        let tokenReads = 0;
        const { client, counter } = testClient((url) => {
            if (url === URLS.token && tokenReads++ === 0) {
                return { status: 400, body: { error: 'boot failed' } };
            }
            return answer(url);
        });

        await startTokenData(client, ROUTE, localStorage);
        await mount(client);

        expect(counter.urls().filter((url) => url === URLS.token)).toHaveLength(2);
        expect(counter.count()).toBe(6);
    });

    it('returns null when the route cannot identify a token', () => {
        const { client, counter } = testClient();

        expect(startTokenData(client, { kind: 'page', page: 'token', coin: 'TDOGE' }))
            .toBeNull();
        expect(counter.count()).toBe(0);
    });
});
