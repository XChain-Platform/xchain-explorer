// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { bucketTrades } from '../../../src/pages/market/marketChartData.js';
import { MarketChartCard } from '../../../src/templates/details/MarketChartCard.jsx';
import { MarketOrderBook } from '../../../src/templates/details/MarketOrderBook.jsx';

afterEach(cleanup);

const NOW = 1_800_000_000;
const DAY = 86_400;
const START = Math.floor((NOW - DAY) / DAY) * DAY;
const trades = [
    { timestamp: START + 10, block_index: 1, price: '10', amount: '2' },
    { timestamp: START + 20, block_index: 2, price: '12', amount: '3' },
];
const book = {
    asks: [['12', '4'], ['11', '1']],
    bids: [['10', '2'], ['9', '3']],
};

describe('market chart and order book', () => {
    it('buckets fixed trades into an open, high, low, close candle', () => {
        expect(bucketTrades(trades, {
            interval: 'day',
            from: NOW - 30 * DAY,
            to: NOW,
        })).toEqual([{
            time: START,
            open: 10,
            high: 12,
            low: 10,
            close: 12,
            volume: 5,
        }]);
    });

    it('draws every toggle while caching endpoint and range reads', async () => {
        const client = {
            read: vi.fn((endpoint) => Promise.resolve(
                endpoint === 'marketHistory'
                    ? { data: trades }
                    : {
                        series: [{
                            source: 'dex',
                            asset: 'CARDRARE',
                            points: [{ t: START, price: '12' }],
                        }],
                    },
            )),
        };
        render(
            <MarketChartCard
                coin="TBTC"
                tick1="CARDRARE"
                tick2="BTC"
                client={client}
                book={book}
                nowSeconds={NOW}
            />,
        );

        const types = screen.getByRole('group', { name: 'Chart type' });
        const ranges = screen.getByRole('group', { name: 'Chart range' });
        expect(await screen.findByRole('img', { name: 'candles chart' })).toBeTruthy();
        expect(client.read).toHaveBeenCalledTimes(1);

        fireEvent.click(within(types).getByRole('button', { name: 'Line' }));
        expect(await screen.findByRole('img', { name: 'line chart' })).toBeTruthy();
        await waitFor(() => expect(client.read).toHaveBeenCalledTimes(2));

        fireEvent.click(within(types).getByRole('button', { name: 'Area' }));
        expect(screen.getByRole('img', { name: 'area chart' })).toBeTruthy();
        expect(client.read).toHaveBeenCalledTimes(2);

        fireEvent.click(within(types).getByRole('button', { name: 'Depth' }));
        expect(screen.getByRole('img', { name: 'depth chart' })).toBeTruthy();
        expect(client.read).toHaveBeenCalledTimes(2);

        fireEvent.click(within(types).getByRole('button', { name: 'Line' }));
        fireEvent.click(within(ranges).getByRole('button', { name: '1D' }));
        await waitFor(() => expect(client.read).toHaveBeenCalledTimes(3));
        expect(client.read.mock.calls[2][2].query.interval).toBe('hour');

        fireEvent.click(within(types).getByRole('button', { name: 'Area' }));
        expect(screen.getByRole('img', { name: 'area chart' })).toBeTruthy();
        expect(client.read).toHaveBeenCalledTimes(3);
    });

    it('renders asks, the last price, and bids in order, with empty fallbacks', () => {
        const view = render(
            <MarketOrderBook
                book={book}
                lastPrice="10.5"
                change="1"
                tick1="CARDRARE"
                tick2="BTC"
            />,
        );
        const asks = screen.getByRole('list', { name: 'ask orders' });
        const price = screen.getByLabelText('Last price');
        const bids = screen.getByRole('list', { name: 'bid orders' });

        expect([...asks.parentElement.children]).toEqual([asks, price, bids]);
        expect(within(asks).getAllByRole('listitem').map((row) => row.textContent))
            .toEqual(['124', '111']);
        expect(price.textContent).toBe('10.5');
        expect(within(bids).getAllByRole('listitem').map((row) => row.textContent))
            .toEqual(['102', '93']);

        view.rerender(
            <MarketOrderBook
                book={{ asks: [], bids: [] }}
                lastPrice="0"
                tick1="CARDRARE"
                tick2="BTC"
            />,
        );
        expect(screen.getByText('No open orders')).toBeTruthy();
    });
});
