// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    MarketsBody,
    marketsSub,
} from '../../../src/pages/markets/MarketsLanding.jsx';
import {
    loadMarketStats,
    mergeMarketStats,
} from '../../../src/pages/markets/marketStats.js';
import { ListPage } from '../../../src/templates/ListPage.jsx';
import { configs } from '../../../src/templates/lists/orders.js';
import { MARKET_STATS } from '../../fixtures/marketStats.js';

const COINS = ['TBTC', 'TLTC', 'TDOGE'];
const MARKET_ROW = {
    id: 8,
    tick1: 'DOGE',
    tick2: 'XCHAIN',
    tick1_price: '0',
    tick1_ask: '0',
    tick1_bid: '0',
    tick2_24hr_volume: '0',
    tick1_24hr_change: '0',
};

function loaded(coin, stats = MARKET_STATS[coin]) {
    return { coin, stats, error: null };
}

function landingData(coins = COINS) {
    const chains = coins.map((coin) => loaded(coin));
    return { chains, merged: mergeMarketStats(chains) };
}

function fakeClient({ failures = [], pendingStats = false } = {}) {
    return {
        read: vi.fn((resource, { COIN }) => {
            if (resource === 'markets') {
                return Promise.resolve({ data: [MARKET_ROW], total: 1 });
            }
            if (resource !== 'marketStats') throw new Error(`Unexpected read: ${resource}`);
            if (pendingStats) return new Promise(() => {});
            if (failures.includes(COIN)) throw new Error(`${COIN} unavailable`);
            return MARKET_STATS[COIN];
        }),
    };
}

function marketsConfig() {
    return configs.find(({ path }) => path === 'markets');
}

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('MarketsBody', () => {
    it('loads once per coin and renders the picked sections and figures in order', async () => {
        const client = fakeClient();
        const data = await loadMarketStats({ client, coins: ['TDOGE', 'TBTC', 'TLTC'] });
        render(<MarketsBody data={data} error={null} />);
        const band = screen.getByRole('region', { name: 'Market statistics' });
        const activity = screen.getByRole('heading', { name: 'Top markets by volume' });
        const priced = screen.getByRole('heading', { name: 'Markets with a last price' });
        const newest = screen.getByRole('heading', { name: 'Newest markets' });

        expect(client.read.mock.calls.map(([resource, variables]) => [resource, variables]))
            .toEqual(COINS.map((coin) => ['marketStats', { COIN: coin }]));
        expect([...band.children].map((card) => card.children[1].textContent)).toEqual([
            '12',
            '6 of 12',
            '0 of 12',
            '10',
        ]);
        expect(band.compareDocumentPosition(activity) & Node.DOCUMENT_POSITION_FOLLOWING)
            .not.toBe(0);
        expect(activity.compareDocumentPosition(priced) & Node.DOCUMENT_POSITION_FOLLOWING)
            .not.toBe(0);
        expect(priced.compareDocumentPosition(newest) & Node.DOCUMENT_POSITION_FOLLOWING)
            .not.toBe(0);
    });

    it('names one failed chain while rendering the successful summaries', async () => {
        const data = await loadMarketStats({
            client: fakeClient({ failures: ['TLTC'] }),
            coins: COINS,
        });

        render(<MarketsBody data={data} error={null} />);

        expect(screen.getByText('Summary missing for Litecoin.')).toBeTruthy();
        expect(screen.getByRole('region', { name: 'Market statistics' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Newest markets' })).toBeTruthy();
    });

    it('shows the unavailable line when every chain failed', async () => {
        const data = await loadMarketStats({
            client: fakeClient({ failures: COINS }),
            coins: COINS,
        });
        const view = render(<MarketsBody data={data} error={null} />);

        expect(screen.getByText('Market summary unavailable.')).toBeTruthy();
        expect(view.container.querySelectorAll('section')).toHaveLength(0);
    });

    it('renders one chain without splits and keeps five newest pairs', () => {
        render(<MarketsBody data={landingData(['TDOGE'])} error={null} />);

        expect(screen.queryByRole('group', { name: 'Markets listed by chain' })).toBeNull();
        expect(screen.getByText('newest first')).toBeTruthy();
        const newest = screen.getByRole('heading', { name: 'Newest markets' }).closest('section');
        expect(within(newest).getAllByRole('listitem')).toHaveLength(5);
    });

    it('renders every null stats section as still counting', () => {
        const fields = [
            'markets_total',
            'priced_total',
            'active_24h_total',
            'fills_total',
            'native_volume_24h',
            'top_volume',
            'movers',
            'priced',
            'newest',
        ];
        const stats = Object.fromEntries(COINS.map((coin) => [coin, {
            ...MARKET_STATS[coin],
            ...Object.fromEntries(fields.map((field) => [field, null])),
            counting: fields,
        }]));
        const chains = COINS.map((coin) => loaded(coin, stats[coin]));

        render(<MarketsBody data={{ chains, merged: mergeMarketStats(chains) }} error={null} />);

        expect(screen.getAllByText('Still counting')).toHaveLength(7);
        expect(screen.queryByText('0')).toBeNull();
        expect(screen.getByRole('heading', { name: 'Top markets by volume' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Markets with a last price' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Newest markets' })).toBeTruthy();
    });

    it('uses the page loading state while landing data is null', () => {
        render(<MarketsBody data={null} error={null} />);

        expect(screen.getByLabelText('Loading page')).toBeTruthy();
    });
});

describe('markets list landing', () => {
    it('renders the network landing, list heading, subtitle, and unchanged table columns', async () => {
        const client = fakeClient();

        render(
            <ListPage
                network="testnet"
                path="markets"
                client={client}
                pageConfig={marketsConfig()}
            />,
        );

        expect(await screen.findByRole('heading', { level: 2, name: 'All markets' })).toBeTruthy();
        expect(await screen.findByText(
            '12 markets, one row per trading pair, every chain merged',
        )).toBeTruthy();
        expect(screen.getAllByRole('columnheader').map((node) => node.textContent)).toEqual([
            'Market',
            'Last Price',
            'Ask',
            'Bid',
            '24h Volume',
            '24h Change',
            'View',
        ]);
        expect(client.read.mock.calls.filter(([resource]) => resource === 'marketStats'))
            .toHaveLength(3);
        expect(client.read.mock.calls.filter(([resource]) => resource === 'markets'))
            .toHaveLength(3);
    });

    it('keeps the table when every landing read fails', async () => {
        const client = fakeClient({ failures: COINS });

        render(
            <ListPage
                network="testnet"
                path="markets"
                client={client}
                pageConfig={marketsConfig()}
            />,
        );

        expect(await screen.findByText('Market summary unavailable.')).toBeTruthy();
        expect(screen.getByRole('table')).toBeTruthy();
    });

    it('renders the chain count and loading network subtitle', async () => {
        const chainClient = fakeClient();
        const chainView = render(
            <ListPage
                coin="TDOGE"
                network="testnet"
                path="markets"
                client={chainClient}
                pageConfig={marketsConfig()}
            />,
        );

        expect(await screen.findByText('7 markets, one row per trading pair')).toBeTruthy();
        chainView.unmount();

        render(
            <ListPage
                network="testnet"
                path="markets"
                client={fakeClient({ pendingStats: true })}
                pageConfig={marketsConfig()}
            />,
        );

        expect(screen.getByText('One row per trading pair, every chain merged')).toBeTruthy();
    });

    it('drops the count for a failed chain or a null total', async () => {
        const failed = await loadMarketStats({
            client: fakeClient({ failures: ['TLTC'] }),
            coins: COINS,
        });
        const nullCount = landingData();
        nullCount.chains[0] = loaded('TBTC', { ...MARKET_STATS.TBTC, markets_total: null });

        expect(marketsSub({ coin: null, data: failed })).toBe(
            'One row per trading pair, every chain merged',
        );
        expect(marketsSub({ coin: null, data: nullCount })).toBe(
            'One row per trading pair, every chain merged',
        );
    });
});
