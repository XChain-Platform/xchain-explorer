// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { apiClient } from '../../../src/api/client.js';
import { MarketHeader } from '../../../src/templates/details/MarketHeader.jsx';
import { configs } from '../../../src/templates/details/trading.js';

function resolvedParams(tab, params) {
    return typeof tab.params === 'function' ? tab.params(params) : params;
}

describe('market activity tabs', () => {
    const config = configs.find(({ type }) => type === 'market');
    const pair = { COIN: 'TBTC', ...config.params('CARDRARE/BTC') };

    it('declares the seven tabs in operator order and uses the market header', () => {
        expect(config.headerComponent).toBe(MarketHeader);
        expect(config.tabs.map(({ label, endpoint }) => [label, endpoint])).toEqual([
            ['Trades', 'marketHistory'],
            ['Order book', 'marketOrderbook'],
            ['Open orders', 'marketOrders'],
            ['Dispenser sales', 'tokenDispenses'],
            ['Cross-chain orders', 'crossChainMatches'],
            ['Swaps', 'tokenSwaps'],
            ['Holders', 'tokenHolders'],
        ]);
        expect(config.tabs[4]).toMatchObject({
            unpaged: true,
            query: { limit: 500 },
            description: 'From the latest 500 cross-chain matches',
        });
    });

    it('resolves every request path for CARDRARE/BTC on TBTC', () => {
        expect(config.tabs.map((tab) => (
            apiClient.url(tab.endpoint, resolvedParams(tab, pair))
        ))).toEqual([
            '/TBTC/api/market/CARDRARE/BTC/history',
            '/TBTC/api/market/CARDRARE/BTC/orderbook',
            '/TBTC/api/market/CARDRARE/BTC/orders',
            '/TBTC/api/dispenses/CARDRARE/token',
            '/TBTC/api/cross_chain_matches',
            '/TBTC/api/swaps/CARDRARE/token',
            '/TBTC/api/holders/CARDRARE',
        ]);
    });

    it('calculates exact trade totals and labels pair-denominated columns', () => {
        const trades = config.tabs[0];
        const [row] = trades.mapRows([{ type: 'buy', price: '0.00002', amount: '1' }]);

        expect(row).toMatchObject({ side: 'Buy', total: '0.00002' });
        expect(trades.columns.map(({ label }) => label)).toEqual([
            'Side',
            'Price (BTC)',
            'Amount (CARDRARE)',
            'Total (BTC)',
            'Time',
            'View',
        ]);
        expect(trades.columns.find(({ key }) => key === 'total').render(row)).toBe('0.00002');
    });

    it('keeps only cross-chain matches for the pair in either direction', () => {
        const crossChain = config.tabs[4];
        const rows = crossChain.mapRows([
            { id: 1, a_tick: 'CARDRARE', b_tick: 'DOGE' },
            {
                id: 2,
                a_chain: 'BTC',
                a_tick: 'CARDRARE',
                a_amount: '2',
                b_chain: 'LTC',
                b_tick: 'BTC',
                b_amount: '0.00004',
            },
            { id: 3, a_tick: 'BTC', b_tick: 'DOGE' },
            {
                id: 4,
                a_chain: 'BTC',
                a_tick: 'BTC',
                a_amount: '0.00002',
                b_chain: 'LTC',
                b_tick: 'CARDRARE',
                b_amount: '1',
            },
        ], pair);

        expect(rows.map(({ id }) => id)).toEqual([2, 4]);
        expect(rows[0]).toMatchObject({
            chains: 'BTC / LTC',
            amounts: '2 CARDRARE / 0.00004 BTC',
        });
    });
});
