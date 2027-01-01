// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createApiClient } from '../../src/api/client.js';
import { AddressPage } from '../../src/pages/address/AddressPage.jsx';
import { startAddressData } from '../../src/shell/bootData/address.js';

const ADDRESS = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';
const ROUTE = Object.freeze({
    kind: 'page',
    page: 'address',
    coin: 'TBTC',
    network: 'testnet',
    id: ADDRESS,
});
const URLS = [
    `/TBTC/api/address/${ADDRESS}`,
    '/TBTC/api/network',
    `/TBTC/api/balances/${ADDRESS}?limit=500`,
    `/TBTC/api/history/${ADDRESS}/address?limit=1`,
    `/TBTC/api/pending/${ADDRESS}/address?view=summary`,
    '/TBTC/api/price_snapshots?limit=100',
    `/TBTC/api/counts/address/${ADDRESS}`,
];

function bodyFor(target) {
    if (target.includes('/api/address/')) return { address: ADDRESS };
    if (target.endsWith('/api/network')) return { coin: { name: 'Bitcoin' } };
    if (target.includes('/api/price_snapshots')) return { data: [] };
    if (target.includes('/api/counts/address/')) {
        return [{ credits: 0, debits: 0, escrows: 0, executions: 0, fees: 0, sends: 0 }];
    }
    return { total: 0, data: [] };
}

function response(status, body) {
    return {
        status,
        ok: status >= 200 && status < 300,
        headers: new Headers(),
        json: vi.fn().mockResolvedValue(body),
    };
}

function addressClient({ rejectFirstAddress = false } = {}) {
    let addressReads = 0;
    const fetch = vi.fn(async (target) => {
        if (target.includes('/api/address/')) {
            addressReads += 1;
            if (rejectFirstAddress && addressReads === 1) {
                return response(400, { error: 'boot failed' });
            }
        }
        return response(200, bodyFor(target));
    });
    return {
        client: createApiClient({ fetch, sleep: async () => {} }),
        fetch,
    };
}

const DISPENSERS = `/TBTC/api/dispensers/${ADDRESS}/address?open=1&sortorder=asc&limit=100`;

async function mountAddress(client) {
    render(<AddressPage coin="TBTC" id={ADDRESS} client={client} />);
    await screen.findByRole('heading', { name: ADDRESS });
}

afterEach(cleanup);

describe('address boot data', () => {
    it('starts every cold address read before the component mounts', async () => {
        const { client, fetch } = addressClient();

        const planned = startAddressData(client, ROUTE, localStorage);

        expect(fetch.mock.calls.map(([target]) => target)).toEqual(URLS);
        await expect(planned).resolves.toEqual(
            Array(URLS.length).fill(expect.objectContaining({ status: 'fulfilled' })),
        );
    });

    it('reuses all boot reads without increasing the plain mount request count', async () => {
        const plain = addressClient();
        await mountAddress(plain.client);
        await waitFor(() => expect(plain.fetch).toHaveBeenCalledTimes(URLS.length + 1));
        cleanup();

        const booted = addressClient();
        await startAddressData(booted.client, ROUTE, localStorage);
        await mountAddress(booted.client);
        await waitFor(() => expect(booted.fetch).toHaveBeenCalledTimes(URLS.length + 1));

        expect(booted.fetch.mock.calls.map(([target]) => target)).toEqual([...URLS, DISPENSERS]);
    });

    it('retries a rejected boot read when the page mounts', async () => {
        const { client, fetch } = addressClient({ rejectFirstAddress: true });

        await startAddressData(client, ROUTE, localStorage);
        await mountAddress(client);

        const addressUrl = URLS[0];
        expect(fetch.mock.calls.map(([target]) => target).filter((target) => target === addressUrl))
            .toHaveLength(2);
        await waitFor(() => expect(fetch).toHaveBeenCalledTimes(URLS.length + 2));
    });

    it('returns null when the route has no address identifier', () => {
        const { client, fetch } = addressClient();

        expect(startAddressData(client, { ...ROUTE, id: undefined }, localStorage)).toBeNull();
        expect(fetch).not.toHaveBeenCalled();
    });
});
