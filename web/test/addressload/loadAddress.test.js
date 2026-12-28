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
import { loadAddress } from '../../src/pages/address/loadAddress.js';
import { scaleList } from '../fixtures/scale.js';
import { createFetchCounter } from '../helpers/fetchCounter.js';
import { checkPageLoad } from '../helpers/loadCheck.js';

const ADDRESS = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';
const URLS = [
    `/TBTC/api/address/${ADDRESS}`,
    '/TBTC/api/network',
    `/TBTC/api/balances/${ADDRESS}?limit=500`,
    `/TBTC/api/history/${ADDRESS}/address?limit=1`,
    `/TBTC/api/pending/${ADDRESS}/address?view=summary`,
    '/TBTC/api/price_snapshots?limit=100',
];

function addressLoad({ coin = 'TBTC', balanceRows = 10, historyData = [{ tx_hash: 'first' }], respond } = {}) {
    const balances = scaleList({ data: [{ tick: 'XCHAIN' }], total: 1 }, balanceRows);
    const counter = createFetchCounter(respond || ((url) => {
        if (url.includes('/api/address/')) return { body: { address: ADDRESS } };
        if (url.endsWith('/api/network')) return { body: { network: coin } };
        if (url.includes('/api/balances/')) return { body: balances };
        return { body: { total: historyData.length, data: historyData } };
    }));
    const client = createApiClient({ fetch: counter.fetch, sleep: async () => {} });
    return { client, counter, loaded: loadAddress(client, coin, ADDRESS), balances };
}

describe('loadAddress', () => {
    it('keeps the six-request budget when balances grow from 10 to 50 rows', async () => {
        const small = addressLoad({ balanceRows: 10 });
        const large = addressLoad({ balanceRows: 50 });

        expect((await small.loaded).balances).toEqual(small.balances);
        expect((await large.loaded).balances).toEqual(large.balances);
        expect(small.counter.urls()).toEqual(URLS);
        expect(large.counter.urls()).toEqual(URLS);
        expect(checkPageLoad({
            page: 'address', expected: 6, small: small.counter.urls(), large: large.counter.urls(),
        })).toEqual([]);
    });

    it('returns the history total and first row', async () => {
        const first = { tx_hash: 'first' };
        const { loaded } = addressLoad({ historyData: [first, { tx_hash: 'second' }] });

        await expect(loaded).resolves.toMatchObject({
            miss: false, historyTotal: 2, historyFirst: first,
        });
    });

    it('returns null when history has no first row', async () => {
        const { loaded } = addressLoad({ historyData: [] });

        await expect(loaded).resolves.toMatchObject({ historyTotal: 0, historyFirst: null });
    });

    it('serves the following history count read without another fetch', async () => {
        const { client, counter, loaded } = addressLoad();
        await loaded;

        await client.readCount('addressHistory', { COIN: 'TBTC', QUERY: ADDRESS });
        expect(counter.urls()).toEqual(URLS);
    });

    it('resolves an invalid TDOGE address as a miss', async () => {
        const { loaded } = addressLoad({
            coin: 'TDOGE',
            respond: (url) => url.includes('/api/address/')
                ? { status: 400, body: { code: 'INVALID_ADDRESS' } }
                : { body: { data: [], total: 0 } },
        });

        await expect(loaded).resolves.toEqual({ miss: true });
    });

    it('rethrows an address failure after the client retries it once', async () => {
        const addressUrl = `/TBTC/api/address/${ADDRESS}`;
        const { loaded, counter } = addressLoad({
            respond: (url) => url === addressUrl
                ? { status: 500, body: { code: 'FAILED' } }
                : { body: { data: [], total: 0 } },
        });

        await expect(loaded).rejects.toMatchObject({ status: 500 });
        expect(counter.urls().filter((url) => url === addressUrl)).toHaveLength(2);
    });

    it('keeps indexed address data when the optional pending read fails', async () => {
        const pendingUrl = `/TBTC/api/pending/${ADDRESS}/address?view=summary`;
        const { loaded } = addressLoad({
            respond: (url) => {
                if (url.includes('/api/address/')) return { body: { address: ADDRESS } };
                if (url.endsWith('/api/network')) return { body: { network: 'TBTC' } };
                if (url.includes('/api/balances/')) return { body: { data: [], total: 0 } };
                if (url === pendingUrl) return { status: 500, body: { code: 'FAILED' } };
                return { body: { data: [], total: 0 } };
            },
        });

        await expect(loaded).resolves.toMatchObject({
            miss: false,
            info: { address: ADDRESS },
            pending: { data: [], total: 0, totals: [] },
        });
    });
});
