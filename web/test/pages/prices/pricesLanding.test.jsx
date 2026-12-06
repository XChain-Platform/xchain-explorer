// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    act, cleanup, fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PricesBody } from '../../../src/pages/prices/PricesLanding.jsx';
import { loadPriceLanding } from '../../../src/pages/prices/priceLanding.js';
import { ListPage } from '../../../src/templates/ListPage.jsx';
import { configs } from '../../../src/templates/lists/oracles.js';
import {
    HISTORY_DAY_EUR,
    HISTORY_DAY_USD,
    HISTORY_HOUR_EUR,
    HISTORY_HOUR_USD,
    NOW,
    PRICE_STATS,
    ROUND_TDOGE,
} from '../../fixtures/priceLanding.js';

const PRICE_ROW = {
    block_index: 68139589,
    block_time: NOW - 300,
    source: 'ndDEAAyn7DcGeaQ6chBWH2vaSdYAXVGNhc',
    version: 0,
    coin: 'DOGE',
    tick: null,
    fiat: null,
    round_number: 14394,
    pair_count: null,
    value: null,
    fee: null,
};

function historyBody(interval, fiat) {
    if (fiat === 'EUR') return interval === 'day' ? HISTORY_DAY_EUR : HISTORY_HOUR_EUR;
    return interval === 'day' ? HISTORY_DAY_USD : HISTORY_HOUR_USD;
}

function fakeClient({
    failSnapshots = false,
    failStats = false,
    stats = PRICE_STATS,
} = {}) {
    return {
        read: vi.fn((resource, params, options) => {
            if (resource === 'prices') {
                return Promise.resolve({ data: [PRICE_ROW], total: 1 });
            }
            if (resource === 'priceSnapshots') {
                return failSnapshots
                    ? Promise.reject(new Error('snapshots unavailable'))
                    : Promise.resolve(ROUND_TDOGE);
            }
            if (resource === 'priceStats') {
                return failStats
                    ? Promise.reject(new Error('stats unavailable'))
                    : Promise.resolve(stats[params.COIN]);
            }
            if (resource === 'priceHistory') {
                return Promise.resolve(historyBody(options.query.interval, options.query.fiat));
            }
            return Promise.reject(new Error(`Unexpected read: ${resource}`));
        }),
    };
}

function pricesConfig() {
    return configs.find(({ path }) => path === 'prices');
}

function renderPrices(client, props = {}) {
    return render(
        <ListPage
            coin="TDOGE"
            network="testnet"
            path="prices"
            client={client}
            pageConfig={pricesConfig()}
            {...props}
        />,
    );
}

function callsFor(client, resource) {
    return client.read.mock.calls.filter(([calledResource]) => calledResource === resource);
}

beforeEach(() => {
    window.localStorage.clear();
    vi.spyOn(Date, 'now').mockReturnValue(NOW * 1000);
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('prices landing page', () => {
    it('loads the chain landing once and renders the selected layout in order', async () => {
        const client = fakeClient();
        expect(pricesConfig().landing).toEqual({
            load: loadPriceLanding,
            Body: PricesBody,
            listTitle: null,
        });
        const view = renderPrices(client);

        expect(await screen.findByText('Round 14,404, 8 min ago')).toBeTruthy();
        const switchGroup = screen.getByRole('radiogroup', { name: 'Fiat currency' });
        const radios = within(switchGroup).getAllByRole('radio');
        expect(radios.map((radio) => radio.textContent)).toEqual([
            'USD', 'EUR', 'GBP', 'JPY', 'CNY', 'KRW',
            'INR', 'CAD', 'AUD', 'CHF', 'BRL', 'MXN',
        ]);
        expect(radios[0].getAttribute('aria-checked')).toBe('true');

        const cards = (await screen.findByRole(
            'article',
            { name: 'BTC/USD price card' },
        )).parentElement;
        const feeds = screen.getByRole('heading', { name: 'Token price feeds' }).closest('section');
        const strip = screen.getByText('4,516').closest('div');
        expect(switchGroup.compareDocumentPosition(cards) & Node.DOCUMENT_POSITION_FOLLOWING)
            .not.toBe(0);
        expect(cards.compareDocumentPosition(feeds) & Node.DOCUMENT_POSITION_FOLLOWING)
            .not.toBe(0);
        expect(feeds.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING)
            .not.toBe(0);

        const landingCalls = client.read.mock.calls.filter(([resource]) => resource !== 'prices');
        expect(landingCalls.map(([resource]) => resource)).toEqual([
            'priceSnapshots',
            'priceStats',
            'priceStats',
            'priceStats',
            'priceHistory',
            'priceHistory',
        ]);
        expect(callsFor(client, 'priceSnapshots')[0][1]).toEqual({ COIN: 'TDOGE' });
        expect(callsFor(client, 'priceStats').map(([, params]) => params.COIN)).toEqual([
            'TBTC', 'TDOGE', 'TLTC',
        ]);

        expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
            'Block', 'Time', 'Source', 'Type', 'Coin', 'Token',
            'Fiat', 'Rounds', 'Pairs', 'Value', 'Fee',
        ]);
        expect(view.container.querySelector('#list-section-title')).toBeNull();
        expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent))
            .toEqual(['Token price feeds']);
        expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby'))
            .toBe('list-page-title');
    });

    it('loads a newly chosen fiat, reuses USD, and does not change the preference', async () => {
        const client = fakeClient();
        renderPrices(client);
        await screen.findByRole('article', { name: 'XCHAIN/USD price card' });

        fireEvent.click(screen.getByRole('radio', { name: 'EUR' }));
        const eurCard = await screen.findByRole('article', { name: 'XCHAIN/EUR price card' });
        expect(within(eurCard).getByText(
            'The oracle publishes XCHAIN in USD only.',
        )).toBeTruthy();
        expect(callsFor(client, 'priceHistory')).toHaveLength(4);
        expect(window.localStorage.getItem('xchain-explorer.pref.fiat')).toBeNull();

        fireEvent.click(screen.getByRole('radio', { name: 'USD' }));
        expect(await screen.findByRole('article', { name: 'XCHAIN/USD price card' })).toBeTruthy();
        expect(callsFor(client, 'priceHistory')).toHaveLength(4);
    });

    it('starts with a stored fiat when the round offers it', async () => {
        window.localStorage.setItem('xchain-explorer.pref.fiat', 'EUR');
        const client = fakeClient();
        renderPrices(client);

        const eur = await screen.findByRole('radio', { name: 'EUR' });
        expect(eur.getAttribute('aria-checked')).toBe('true');
        expect(await screen.findByRole('article', { name: 'XCHAIN/EUR price card' })).toBeTruthy();
        expect(callsFor(client, 'priceHistory').map(([, , options]) => options.query.fiat))
            .toEqual(['EUR', 'EUR']);
    });

    it('ignores a fiat response after the selection changes again', async () => {
        const client = fakeClient();
        const data = await loadPriceLanding({
            client,
            network: 'testnet',
            coin: 'TDOGE',
            coins: ['TDOGE'],
            now: NOW,
        });
        const usd = await data.loadFiat('USD');
        const eur = await data.loadFiat('EUR');
        let resolveEur;
        const delayedEur = new Promise((resolve) => { resolveEur = resolve; });
        data.loadFiat = vi.fn((fiat) => (
            fiat === 'EUR' ? delayedEur : Promise.resolve(usd)
        ));

        render(<PricesBody data={data} error={null} network="testnet" coin="TDOGE" />);
        await screen.findByRole('article', { name: 'XCHAIN/USD price card' });
        fireEvent.click(screen.getByRole('radio', { name: 'EUR' }));
        await waitFor(() => expect(data.loadFiat).toHaveBeenCalledWith('EUR'));
        fireEvent.click(screen.getByRole('radio', { name: 'USD' }));
        await screen.findByRole('article', { name: 'XCHAIN/USD price card' });

        await act(async () => { resolveEur(eur); });
        expect(screen.queryByRole('article', { name: 'XCHAIN/EUR price card' })).toBeNull();
        expect(screen.getByRole('radio', { name: 'USD' }).getAttribute('aria-checked')).toBe('true');
    });

    it('uses TBTC for the network view shared oracle reads', async () => {
        const client = fakeClient();
        renderPrices(client, { coin: undefined });

        await screen.findByRole('article', { name: 'BTC/USD price card' });
        expect(callsFor(client, 'priceSnapshots')[0][1]).toEqual({ COIN: 'TBTC' });
        expect(callsFor(client, 'priceHistory').map(([, params]) => params.COIN))
            .toEqual(['TBTC', 'TBTC']);
    });

    it('keeps feeds, anchor stats, and the table when snapshots fail', async () => {
        const client = fakeClient({ failSnapshots: true });
        renderPrices(client);

        expect(await screen.findByText('Oracle prices unavailable right now.')).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Token price feeds' })).toBeTruthy();
        expect(screen.getByText('4,516')).toBeTruthy();
        expect(screen.getByRole('table')).toBeTruthy();
        expect(callsFor(client, 'priceHistory')).toHaveLength(0);
    });

    it('passes null counting sections through and renders each as Still counting', async () => {
        const stats = Object.fromEntries(Object.entries(PRICE_STATS).map(([coin, body]) => [
            coin,
            {
                ...body,
                batches: null,
                feeds: null,
                counting: ['batches', 'feeds'],
            },
        ]));
        const loaderClient = fakeClient({ stats });
        const loaded = await loadPriceLanding({
            client: loaderClient,
            network: 'testnet',
            coin: 'TDOGE',
            coins: ['TDOGE'],
            now: NOW,
        });

        expect(loaded.stats.map(({ body }) => body)).toEqual([
            stats.TBTC, stats.TDOGE, stats.TLTC,
        ]);
        expect(loaded.feeds.body).toBe(stats.TDOGE);

        render(<PricesBody data={loaded} error={null} network="testnet" coin="TDOGE" />);
        expect(await screen.findAllByText('Still counting')).toHaveLength(2);
        expect(screen.queryByText(/0 batches anchored/)).toBeNull();
        expect(screen.queryByText(/unavailable right now/i)).toBeNull();
    });

    it('shows Still counting rather than an error when stats reads are unavailable', async () => {
        const client = fakeClient({ failStats: true });
        renderPrices(client);

        expect(await screen.findAllByText('Still counting')).toHaveLength(2);
        expect(screen.getByRole('table')).toBeTruthy();
        expect(screen.queryByText(/stats unavailable/i)).toBeNull();
    });

    it('shows the shared page loading state while landing data is null', () => {
        render(<PricesBody data={null} error={null} network="testnet" coin="TDOGE" />);
        expect(screen.getByRole('region', { name: 'Loading page' })).toBeTruthy();
    });
});
