// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { MarketOrderBook } from '../../../src/templates/details/MarketOrderBook.jsx';
import styles from '../../../src/templates/details/marketOrderBook.module.css';

afterEach(cleanup);

const book = {
    asks: [
        ['108.00000000', '8.8'],
        ['101.00000000', '1.1'],
        ['106.00000000', '6.6'],
        ['103.00000000', '3.3'],
        ['107.00000000', '7.7'],
        ['105.00000000', '5.5'],
        ['102.00000000', '2.2'],
        ['104.00000000', '4.4'],
    ],
    bids: [
        ['92.00000000', '18.8'],
        ['99.00000000', '11.1'],
        ['94.00000000', '16.6'],
        ['97.00000000', '13.3'],
        ['93.00000000', '17.7'],
        ['95.00000000', '15.5'],
        ['98.00000000', '12.2'],
        ['96.00000000', '14.4'],
    ],
};

function renderedLevels(name) {
    return within(screen.getByRole('list', { name }))
        .getAllByRole('listitem')
        .map((row) => row.textContent);
}

function renderBook(props = {}) {
    return render(
        <MarketOrderBook
            book={book}
            lastPrice="9007199254740993.123456789"
            tick1="CARDRARE"
            tick2="BTC"
            {...props}
        />,
    );
}

describe('MarketOrderBook', () => {
    it('shows the six nearest asks and bids in market order around the last price', () => {
        renderBook();

        const askList = screen.getByRole('list', { name: 'ask orders' });
        const lastPrice = screen.getByLabelText('Last price');
        const bidList = screen.getByRole('list', { name: 'bid orders' });

        expect(screen.getByRole('heading', { name: 'ORDER BOOK' })).toBeTruthy();
        expect(screen.getByText('Price (BTC)')).toBeTruthy();
        expect(screen.getByText('CARDRARE')).toBeTruthy();
        expect(renderedLevels('ask orders')).toEqual([
            '1066.6', '1055.5', '1044.4', '1033.3', '1022.2', '1011.1',
        ]);
        expect(lastPrice.textContent).toBe('9,007,199,254,740,993.12345678');
        expect(renderedLevels('bid orders')).toEqual([
            '9911.1', '9812.2', '9713.3', '9614.4', '9515.5', '9416.6',
        ]);
        expect([...askList.parentElement.children]).toEqual([askList, lastPrice, bidList]);
        expect(askList.firstElementChild.classList.contains(styles.ask)).toBe(true);
        expect(bidList.firstElementChild.classList.contains(styles.bid)).toBe(true);
    });

    it('shows an up arrow for a positive change and a down arrow for a negative change', () => {
        const view = renderBook({ change: '0.01' });

        expect(screen.getByLabelText('Price increased')).toBeTruthy();
        expect(screen.queryByLabelText('Price decreased')).toBeNull();

        view.rerender(
            <MarketOrderBook
                book={book}
                lastPrice="100"
                change="-0.01"
                tick1="CARDRARE"
                tick2="BTC"
            />,
        );
        expect(screen.queryByLabelText('Price increased')).toBeNull();
        expect(screen.getByLabelText('Price decreased')).toBeTruthy();
    });

    it.each([undefined, '0'])('shows no direction arrow for change %s', (change) => {
        renderBook({ change });

        expect(screen.queryByLabelText('Price increased')).toBeNull();
        expect(screen.queryByLabelText('Price decreased')).toBeNull();
    });

    it.each([undefined, { asks: [], bids: [] }])(
        'shows the empty state for book %s',
        (emptyBook) => {
            renderBook({ book: emptyBook });

            expect(screen.getByText('No open orders')).toBeTruthy();
            expect(screen.queryByRole('list')).toBeNull();
        },
    );
});
