// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/pages/addresses/loadAddressStats.js', async (importOriginal) => {
    const actual = await importOriginal();
    return { ...actual, loadAddressStats: vi.fn(actual.loadAddressStats) };
});

import { App } from '../../../src/App.jsx';
import { createApiClient } from '../../../src/api/client.js';
import {
    addressesLanding,
    AddressesLandingBody,
} from '../../../src/pages/addresses/addressesLanding.jsx';
import { loadAddressStats } from '../../../src/pages/addresses/loadAddressStats.js';
import { ListPage } from '../../../src/templates/ListPage.jsx';
import { listConfig } from '../../../src/templates/listRegistry.js';
import { addressStatsBody, richListBody } from '../../fixtures/addressStats.js';
import { createFetchCounter } from '../../helpers/fetchCounter.js';

const CONFIG = Object.freeze({
    defaultNetwork: 'testnet',
    legacyBase: 'https://legacy.example',
    theme: {},
});
const STATS_PATH = '/api/stats/addresses';

function listBody(coin, rows) {
    return {
        data: Array.from({ length: rows }, (_, index) => ({
            block_index: 4909873 - index,
            timestamp: 1760000000 - index,
            source: `${coin.toLowerCase()}-registered-address-${index + 1}`,
            fee_preference: index % 2,
            require_memo: index % 2,
        })),
        total: rows,
    };
}

async function responseJson(response) {
    if (response.ok) return response.json();
    const error = new Error(`Request failed with status ${response.status}`);
    error.status = response.status;
    throw error;
}

function pageClient({ listRows = 10, newest = 6 } = {}) {
    const counter = createFetchCounter((url) => {
        const coin = url.split('/')[1];
        if (url.includes(STATS_PATH)) {
            return { body: addressStatsBody(coin, { newest }) };
        }
        if (url.includes('/api/rich_list/XCHAIN')) {
            return coin === 'TLTC'
                ? { status: 404, body: { error: 'not found' } }
                : { body: richListBody(coin) };
        }
        if (url.includes('/api/addresses')) return { body: listBody(coin, listRows) };
        throw new Error(`Missing fixture for ${url}`);
    });
    const base = createApiClient({ fetch: counter.fetch, sleep: async () => {} });
    const read = (name, params, options) => {
        if (name !== 'addressStats') return base.read(name, params, options);
        return counter.fetch(`/${params.COIN}${STATS_PATH}`).then(responseJson);
    };
    return { client: { ...base, read }, counter };
}

function openPath(path) {
    window.history.replaceState(null, '', path);
}

function follows(first, second) {
    return Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
}

async function renderApp(path, options) {
    openPath(path);
    const { client, counter } = pageClient(options);
    render(<App config={CONFIG} client={client} />);
    await screen.findByRole('table');
    await waitFor(() => expect(screen.queryByText('Loading address activity')).toBeNull());
    return counter;
}

async function renderListOnly(path, listRows) {
    openPath(path);
    const { client, counter } = pageClient({ listRows });
    const addressConfig = listConfig('addresses');
    const chain = path.startsWith('/TBTC/') ? 'TBTC' : null;
    render(
        <ListPage
            coin={chain}
            network="testnet"
            path="addresses"
            client={client}
            config={{ ...addressConfig, landing: undefined }}
        />,
    );
    await screen.findByRole('table');
    return counter.count();
}

afterEach(() => {
    cleanup();
    window.localStorage.clear();
    vi.mocked(loadAddressStats).mockClear();
});

describe('addresses landing page', () => {
    it('renders the selected network layout in sheet order above the registered table', async () => {
        const pending = renderApp('/testnet/addresses');

        expect(screen.getByText('ADDRESS actions, newest first')).toBeTruthy();
        await pending;

        const pageTitle = screen.getByRole('heading', { level: 1, name: 'Addresses' });
        const heroTitle = screen.getByRole('heading', { level: 3, name: 'Active versus total' });
        const newestTitle = screen.getByRole('heading', { level: 3, name: 'Newest addresses' });
        const holdersTitle = screen.getByRole('heading', { level: 3, name: 'Biggest holders' });
        const note = screen.getByText(/The table below lists ADDRESS registrations only/);
        const listTitle = screen.getByRole('heading', { level: 2, name: 'Registered addresses' });
        const table = screen.getByRole('table');

        expect(follows(pageTitle, heroTitle)).toBe(true);
        expect(follows(heroTitle, newestTitle)).toBe(true);
        expect(follows(newestTitle, holdersTitle)).toBe(true);
        expect(follows(holdersTitle, note)).toBe(true);
        expect(follows(note, listTitle)).toBe(true);
        expect(follows(listTitle, table)).toBe(true);

        const total = screen.getByText('of 97');
        expect(total.previousElementSibling.textContent).toBe('21');
        expect(screen.getByText(/on Bitcoin, 54 holders/)).toBeTruthy();
        expect(note.textContent).toContain('1 so far');
        expect(screen.getByText('1 ADDRESS actions, newest first')).toBeTruthy();
        expect(screen.queryByText(/needs new endpoint/i)).toBeNull();
        expect(screen.queryByText('DATA SOURCES')).toBeNull();
    });

    it('keeps the registered table when Litecoin has no XCHAIN holders', async () => {
        await renderApp('/TLTC/addresses');

        expect(screen.getByText('XCHAIN is not issued on Litecoin yet.')).toBeTruthy();
        expect(screen.getByRole('heading', { level: 2, name: 'Registered addresses' })).toBeTruthy();
        expect(screen.getByRole('table')).toBeTruthy();
    });

    it('describes zero registrations without showing a numeric zero', async () => {
        await renderApp('/TBTC/addresses');

        expect(screen.getByText(/memo preferences\), none so far/)).toBeTruthy();
        expect(screen.getByText('0 ADDRESS actions, newest first')).toBeTruthy();
    });

    it('drops the count from the list subtitle while loading or incomplete', () => {
        expect(addressesLanding.listSub({ data: null })).toBe('ADDRESS actions, newest first');
        expect(addressesLanding.listSub({
            data: { failed: ['TLTC'], registered_total: 1 },
        })).toBe('ADDRESS actions, newest first');
        expect(addressesLanding.listSub({
            data: { failed: [], registered_total: null },
        })).toBe('ADDRESS actions, newest first');
        expect(addressesLanding.listSub({
            data: { failed: [], registered_total: 1200 },
        })).toBe('1,200 ADDRESS actions, newest first');
    });

    it('renders null and counting stats sections as still counting', async () => {
        const counting = ['used_total', 'registered_total', 'first_action_time', 'active', 'newest'];
        const result = await loadAddressStats({
            network: 'testnet',
            coin: 'TBTC',
            coins: ['TBTC'],
            readStats: () => ({
                ...addressStatsBody('TBTC'),
                counting,
                used_total: null,
                registered_total: null,
                first_action_time: null,
                active: null,
                newest: null,
            }),
            readHolders: () => richListBody('TBTC'),
        });

        expect(result.counting).toEqual(counting);
        expect(result.used_total).toBeNull();
        expect(result.registered_total).toBeNull();
        expect(result.first_action_time).toBeNull();
        expect(result.active).toBeNull();
        expect(result.newest).toBeNull();

        render(<AddressesLandingBody data={result} error={null} />);
        expect(screen.getAllByText('Still counting')).toHaveLength(3);
        expect(screen.queryByText('0')).toBeNull();
        expect(screen.queryByText('–')).toBeNull();
        expect(screen.queryByText(/not available right now/i)).toBeNull();
    });

    it.each([
        ['registered_total', null, []],
        ['registered_total', 1, ['registered_total']],
        ['first_action_time', null, []],
        ['first_action_time', 1756000000, ['first_action_time']],
    ])('renders %s as still counting when its value or counting marker is incomplete', (
        section,
        value,
        counting,
    ) => {
        const data = {
            ...addressStatsBody('TBTC'),
            coins: ['TBTC'],
            failed: [],
            counting,
            chains: [],
            newest: [],
            holders: null,
            [section]: value,
        };

        render(<AddressesLandingBody data={data} error={null} />);

        expect(screen.getByText('Still counting')).toBeTruthy();
    });

    it('nulls every aggregate when one chain stats request fails', async () => {
        const result = await loadAddressStats({
            network: 'testnet',
            coins: ['TBTC', 'TLTC'],
            readStats: (one) => one === 'TLTC'
                ? Promise.reject(new Error('failed'))
                : addressStatsBody(one),
            readHolders: () => richListBody('TBTC'),
        });

        expect(result.failed).toEqual(['TLTC']);
        expect(result.counting).toEqual(expect.arrayContaining([
            'used_total',
            'registered_total',
            'first_action_time',
            'active',
            'newest',
        ]));
        expect(result.used_total).toBeNull();
        expect(result.registered_total).toBeNull();
        expect(result.first_action_time).toBeNull();
        expect(result.active).toBeNull();
        expect(result.newest).toBeNull();
        expect(result.chains).toEqual(expect.arrayContaining([
            expect.objectContaining({ coin: 'TLTC', failed: true }),
        ]));
    });

    it('shows one availability line for a landing error', () => {
        const { container } = render(
            <AddressesLandingBody data={null} error={new Error('failed')} />,
        );

        expect(screen.getByText('Address figures are not available right now.')).toBeTruthy();
        expect(container.querySelectorAll('section')).toHaveLength(0);
    });

    it('keeps the registered table visible when the landing rejects', async () => {
        vi.mocked(loadAddressStats).mockRejectedValueOnce(new Error('failed'));
        await renderApp('/TBTC/addresses');

        expect(screen.getByText('Address figures are not available right now.')).toBeTruthy();
        expect(screen.getByRole('heading', { level: 2, name: 'Registered addresses' })).toBeTruthy();
        expect(screen.getByRole('table')).toBeTruthy();
    });
});

describe('addresses request budget', () => {
    it.each([
        ['/testnet/addresses', 3],
        ['/TBTC/addresses', 1],
    ])('is fixed for %s across list and newest sizes', async (path, statsReads) => {
        const listOnlyCounts = [];
        const landingCounts = [];
        for (const [listRows, newest] of [[10, 3], [50, 6]]) {
            const listOnlyCount = await renderListOnly(path, listRows);
            listOnlyCounts.push(listOnlyCount);
            cleanup();

            const counter = await renderApp(path, { listRows, newest });
            landingCounts.push(counter.count());
            const statsUrls = counter.urls().filter((url) => url.includes(STATS_PATH));
            const holderUrls = counter.urls().filter((url) => (
                url.includes('/TBTC/api/rich_list/XCHAIN')
            ));

            expect(statsUrls).toHaveLength(statsReads);
            expect(holderUrls).toHaveLength(1);
            expect(counter.count()).toBe(listOnlyCount + statsReads + 1);
            expect(counter.repeats()).toEqual([]);
            cleanup();
        }
        expect(new Set(listOnlyCounts).size).toBe(1);
        expect(new Set(landingCounts).size).toBe(1);
    });
});
