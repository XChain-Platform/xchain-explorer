// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MarketChartCard } from '../../../src/templates/details/MarketChartCard.jsx';
import chartStyles from '../../../src/templates/details/marketChart.module.css';

afterEach(cleanup);

const NOW = 1_800_000_000;
const DAY = 86_400;
const BUCKET = Math.floor((NOW - DAY) / DAY) * DAY;
const trades = [
    { timestamp: BUCKET + 10, block_index: 1, price: '10', amount: '2' },
    { timestamp: BUCKET + 20, block_index: 2, price: '12', amount: '3' },
];
const priceHistory = {
    series: [{
        source: 'dex',
        asset: 'CARDRARE',
        points: [{ t: BUCKET, price: '12' }],
    }],
};
const book = {
    bids: [['10', '2'], ['9', '3']],
    asks: [['11', '1'], ['12', '4']],
};

function stubClient() {
    return {
        read: vi.fn((name) => {
            if (name === 'marketHistory') return Promise.resolve({ data: trades });
            if (name === 'priceHistory') return Promise.resolve(priceHistory);
            return Promise.reject(new Error(`Unexpected read: ${name}`));
        }),
    };
}

function renderCard(client = stubClient()) {
    const view = render(
        <MarketChartCard
            coin="TBTC"
            tick1="CARDRARE"
            tick2="BTC"
            client={client}
            book={book}
            nowSeconds={NOW}
        />,
    );
    return { client, ...view };
}

describe('MarketChartCard', () => {
    it('caches chart reads by endpoint and range and draws every mode', async () => {
        const { client, container } = renderCard();
        const types = screen.getByRole('group', { name: 'Chart type' });
        const ranges = screen.getByRole('group', { name: 'Chart range' });

        expect(within(types).getByRole('button', { name: 'Candles' }).getAttribute('aria-pressed'))
            .toBe('true');
        expect(within(ranges).getByRole('button', { name: '1M' }).getAttribute('aria-pressed'))
            .toBe('true');
        expect(await screen.findByRole('img', { name: 'candles chart' })).toBeTruthy();
        expect(container.querySelectorAll(`.${chartStyles.candleBody}`)).toHaveLength(1);
        expect(client.read).toHaveBeenCalledTimes(1);
        expect(client.read).toHaveBeenLastCalledWith(
            'marketHistory',
            { COIN: 'TBTC', TICK1: 'CARDRARE', TICK2: 'BTC' },
            { query: { limit: 500 } },
        );

        fireEvent.click(within(types).getByRole('button', { name: 'Line' }));
        expect(await screen.findByRole('img', { name: 'line chart' })).toBeTruthy();
        await waitFor(() => expect(client.read).toHaveBeenCalledTimes(2));
        expect(client.read).toHaveBeenLastCalledWith(
            'priceHistory',
            { COIN: 'TBTC', TICK1: 'CARDRARE', TICK2: 'BTC' },
            { query: {
                assets: 'CARDRARE',
                quote: 'BTC',
                interval: 'day',
                from: NOW - 30 * DAY,
                to: NOW,
            } },
        );
        expect(container.querySelector(`.${chartStyles.volumeBar}`).getAttribute('height'))
            .not.toBe('0');

        fireEvent.click(within(types).getByRole('button', { name: 'Area' }));
        expect(screen.getByRole('img', { name: 'area chart' })).toBeTruthy();
        expect(client.read).toHaveBeenCalledTimes(2);
        fireEvent.click(within(types).getByRole('button', { name: 'Candles' }));
        expect(screen.getByRole('img', { name: 'candles chart' })).toBeTruthy();
        expect(client.read).toHaveBeenCalledTimes(2);

        fireEvent.click(within(types).getByRole('button', { name: 'Line' }));
        fireEvent.click(within(ranges).getByRole('button', { name: '1D' }));
        await waitFor(() => expect(client.read).toHaveBeenCalledTimes(3));
        expect(client.read.mock.calls[2][0]).toBe('priceHistory');
        expect(client.read.mock.calls[2][2].query.interval).toBe('hour');

        fireEvent.click(within(types).getByRole('button', { name: 'Depth' }));
        expect(screen.getByRole('img', { name: 'depth chart' })).toBeTruthy();
        expect(container.querySelectorAll(`path.${chartStyles.bidArea}`)).toHaveLength(1);
        expect(container.querySelectorAll(`path.${chartStyles.askArea}`)).toHaveLength(1);
        expect(client.read).toHaveBeenCalledTimes(3);
    });

    it('shows the empty chart state after a rejected read', async () => {
        let rejectRead;
        const client = {
            read: vi.fn(() => new Promise((resolve, reject) => {
                rejectRead = reject;
            })),
        };
        renderCard(client);
        await waitFor(() => expect(rejectRead).toBeTypeOf('function'));

        await act(async () => {
            rejectRead(new Error('unavailable'));
            await Promise.resolve();
        });

        expect(screen.getByText('No trades yet')).toBeTruthy();
        expect(screen.queryByRole('img')).toBeNull();
        expect(client.read).toHaveBeenCalledTimes(1);
    });
});
