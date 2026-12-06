// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/pages/blocks/blocksLandingData.js', async (importOriginal) => {
    const actual = await importOriginal();
    return { ...actual, loadBlocksLanding: vi.fn(actual.loadBlocksLanding) };
});

import { App } from '../../../src/App.jsx';
import { createApiClient } from '../../../src/api/client.js';
import { blocksLanding } from '../../../src/pages/blocks/blocksLanding.jsx';
import { loadBlocksLanding } from '../../../src/pages/blocks/blocksLandingData.js';
import {
    blockListBody,
    blockStatsBody,
    statusBody,
} from '../../fixtures/blocksLanding.js';
import { createFetchCounter } from '../../helpers/fetchCounter.js';

const CONFIG = Object.freeze({
    defaultNetwork: 'testnet',
    legacyBase: 'https://legacy.example',
    theme: {},
});
const COINS = ['TBTC', 'TLTC', 'TDOGE'];
const AVERAGES = Object.freeze({ TBTC: 588, TLTC: 46, TDOGE: 33 });
const STATUS = statusBody({
    TBTC: { state: 'live', decoderLag: 0, chainLag: 0, halted: false },
    TLTC: { state: 'live', decoderLag: 0, chainLag: 0, halted: false },
    TDOGE: { state: 'behind', decoderLag: 3, chainLag: 0, halted: false },
});

function responseJson(response) {
    if (response.ok) return response.json();
    throw new Error(`Request failed with status ${response.status}`);
}

function pageClient({ tableRows = 10, landingRows = 7 } = {}) {
    const counter = createFetchCounter((url) => {
        const coin = url.split('/')[1];
        if (url.includes('/api/stats/blocks')) {
            return { body: blockStatsBody(coin, { avg: AVERAGES[coin] }) };
        }
        if (url.includes('/api/status')) return { body: STATUS };
        if (url.includes('/api/blocks')) {
            return {
                body: blockListBody(coin, {
                    rows: url.includes('limit=7') ? landingRows : tableRows,
                }),
            };
        }
        throw new Error(`Missing fixture for ${url}`);
    });
    const base = createApiClient({ fetch: counter.fetch, sleep: async () => {} });
    const read = (name, params, options) => {
        if (name !== 'blockStats') return base.read(name, params, options);
        return counter.fetch(`/${params.COIN}/api/stats/blocks`).then(responseJson);
    };
    return { client: { ...base, read }, counter };
}

function follows(first, second) {
    return Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
}

async function renderApp(path, options) {
    window.history.replaceState(null, '', path);
    const { client, counter } = pageClient(options);
    render(<App config={CONFIG} client={client} />);
    await screen.findByRole('table');
    await waitFor(() => expect(screen.queryByText('Loading')).toBeNull());
    return counter;
}

afterEach(() => {
    cleanup();
    window.localStorage.clear();
    vi.mocked(loadBlocksLanding).mockClear();
});

describe('blocks landing page', () => {
    it('renders the selected network layout in sheet order', async () => {
        window.history.replaceState(null, '', '/testnet/blocks');
        const { client } = pageClient();
        render(<App config={CONFIG} client={client} />);

        // Pages load as lazy chunks, so the landing copy appears once its chunk resolves.
        expect(await screen.findByText('Newest first, every chain')).toBeTruthy();
        await screen.findByRole('table');
        await screen.findByText('554,361 blocks, newest first, every chain');

        const title = screen.getByRole('heading', { level: 1, name: 'Blocks' });
        const band = screen.getByRole('region', { name: 'Block statistics' });
        const tiles = [...band.children];
        const latest = screen.getByRole('heading', { level: 3, name: 'Latest blocks' });
        const listTitle = screen.getByRole('heading', { level: 2, name: 'All blocks' });
        const table = screen.getByRole('table');

        expect(tiles.map((tile) => within(tile).getByText(
            /^(Chain tip|Blocks indexed|Sync|Average block time)$/,
        ).textContent)).toEqual([
            'Chain tip', 'Blocks indexed', 'Sync', 'Average block time',
        ]);
        expect(tiles.map((tile) => within(tile).getAllByRole('listitem').length))
            .toEqual([3, 3, 3, 3]);
        expect(follows(title, band)).toBe(true);
        expect(follows(band, latest)).toBe(true);
        expect(follows(latest, listTitle)).toBe(true);
        expect(follows(listTitle, table)).toBe(true);
        expect(screen.getByText('554,361')).toBeTruthy();
        expect(screen.queryByText(/needs new endpoint/i)).toBeNull();
        expect(screen.queryByText(/data sources/i)).toBeNull();
    });

    it('renders only Bitcoin on the chain view with the fixture count', async () => {
        await renderApp('/TBTC/blocks');

        const band = screen.getByRole('region', { name: 'Block statistics' });
        expect(within(band).getAllByText('Bitcoin')).toHaveLength(4);
        expect(within(band).queryByText('Litecoin')).toBeNull();
        expect(within(band).queryByText('Dogecoin')).toBeNull();
        expect(screen.getByText('15,329 blocks, newest first')).toBeTruthy();
        expect(screen.getAllByRole('region', { name: /latest blocks$/i })).toHaveLength(1);
    });

    it('drops the count while loading or when block totals are incomplete', () => {
        expect(blocksLanding.listSub({ coins: COINS, data: null }))
            .toBe('Newest first, every chain');
        expect(blocksLanding.listSub({
            coins: COINS,
            data: { total: 1, chains: [{ blocksFailed: true }] },
        })).toBe('Newest first, every chain');
        expect(blocksLanding.listSub({
            coins: ['TBTC'],
            data: { total: null, chains: [{ blocksFailed: false }] },
        })).toBe('Newest first');
    });

    it('passes null and counting stats through and renders still counting', async () => {
        const counting = ['avg_block_seconds'];
        const data = await loadBlocksLanding({
            coins: ['TBTC'],
            readBlocks: (coin) => blockListBody(coin),
            readStats: (coin) => ({
                ...blockStatsBody(coin),
                avg_block_seconds: null,
                counting,
            }),
            readStatus: () => STATUS,
        });

        expect(data.chains[0].avgSeconds).toBeNull();
        expect(data.chains[0].counting).toBe(counting);
        render(<blocksLanding.Body data={data} coins={['TBTC']} />);
        expect(screen.getByText('Still counting')).toBeTruthy();
        expect(screen.queryByText('–')).toBeNull();
    });

    it('shows still counting when the stats endpoint is unavailable', async () => {
        const data = await loadBlocksLanding({
            coins: ['TBTC'],
            readBlocks: (coin) => blockListBody(coin),
            readStats: () => Promise.reject(new Error('missing endpoint')),
            readStatus: () => STATUS,
        });

        render(<blocksLanding.Body data={data} coins={['TBTC']} />);
        expect(screen.getByText('Still counting')).toBeTruthy();
    });

    it.each([
        ['/testnet/blocks', 3, 7],
        ['/TBTC/blocks', 1, 3],
    ])('keeps the read plan fixed for %s', async (path, coinCount, landingCount) => {
        const counts = [];
        for (const options of [
            { tableRows: 10, landingRows: 3 },
            { tableRows: 50, landingRows: 7 },
        ]) {
            cleanup();
            const counter = await renderApp(path, options);
            const urls = counter.urls();
            const landingBlocks = urls.filter((url) => (
                url.includes('/api/blocks') && url.includes('limit=7')
            ));
            const stats = urls.filter((url) => url.includes('/api/stats/blocks'));
            const statuses = urls.filter((url) => url.includes('/api/status'));
            const landing = [...landingBlocks, ...stats, ...statuses];
            const other = urls.filter((url) => !landing.includes(url));

            expect(counter.repeats()).toEqual([]);
            expect(landingBlocks).toHaveLength(coinCount);
            expect(stats).toHaveLength(coinCount);
            expect(statuses).toHaveLength(1);
            expect(landing).toHaveLength(landingCount);
            expect(other).toHaveLength(coinCount);
            expect(other.every((url) => url.includes('/api/blocks'))).toBe(true);
            expect(counter.count()).toBe(landingCount + coinCount);
            counts.push(counter.count());
        }
        expect(counts[0]).toBe(counts[1]);
    });
});
