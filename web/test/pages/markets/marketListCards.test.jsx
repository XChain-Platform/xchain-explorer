// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { cleanup, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
    NewestMarketsCard,
    PricedMarketsCard,
} from '../../../src/pages/markets/MarketListCards.jsx';
import { mergeMarketStats } from '../../../src/pages/markets/marketStats.js';
import { MARKET_STATS } from '../../fixtures/marketStats.js';

const source = readFileSync('web/src/pages/markets/MarketListCards.jsx', 'utf8');
const stylesheet = readFileSync(
    'web/src/pages/markets/marketListCards.module.css',
    'utf8',
);

function loaded(coin) {
    return { coin, stats: MARKET_STATS[coin], error: null };
}

function card(view, name) {
    return view.getByRole('heading', { level: 3, name }).closest('section');
}

function rows(section) {
    return within(section).getAllByRole('listitem');
}

const merged = mergeMarketStats([
    loaded('TDOGE'),
    loaded('TBTC'),
    loaded('TLTC'),
]);

afterEach(cleanup);

describe('PricedMarketsCard', () => {
    it('renders all merged priced markets in chain order', () => {
        const view = render(<PricedMarketsCard summary={merged} />);
        const section = card(view, 'Markets with a last price');
        const rendered = rows(section);

        expect(within(section).getByText('all time')).toBeTruthy();
        expect(rendered.map((row) => within(row).getAllByRole('link')[0].textContent)).toEqual([
            'CARDRARE/BTC',
            'CARDCOMMON/JAVIERTEST',
            'VILLAR/CHIGUIREITOR',
            'DOGESWAP/MGRTEST',
            'SWAPTEST/DOGE',
            'DOGESWAP/DOGE',
        ]);
        expect(rendered.map((row) => row.textContent)).toEqual([
            'CARDRARE/BTCno open bid or ask0.00002BTC',
            'CARDCOMMON/JAVIERTESTno open bid or ask100JAVIERTEST',
            'VILLAR/CHIGUIREITORbid 1.5 · ask 1.52CHIGUIREITOR',
            'DOGESWAP/MGRTESTno open bid or ask1MGRTEST',
            'SWAPTEST/DOGEno open bid or ask3DOGE',
            'DOGESWAP/DOGEno open bid or ask0.021DOGE',
        ]);
    });

    it('describes one-sided books independently', () => {
        const summary = {
            priced: [
                { coin: 'TBTC', id: 1, tick1: 'BID', tick2: 'BTC', price: '2', bid: '1.25', ask: '0' },
                { coin: 'TLTC', id: 2, tick1: 'ASK', tick2: 'LTC', price: '3', bid: '-1', ask: '2.5' },
            ],
        };
        const view = render(<PricedMarketsCard summary={summary} />);
        const rendered = rows(card(view, 'Markets with a last price'));

        expect(rendered[0].textContent).toContain('bid 1.25');
        expect(rendered[0].textContent).not.toContain('ask');
        expect(rendered[1].textContent).toContain('ask 2.5');
        expect(rendered[1].textContent).not.toContain('bid');
    });

    it('renders its empty state', () => {
        const view = render(<PricedMarketsCard summary={{ coins: ['TBTC'], priced: [] }} />);
        const section = card(view, 'Markets with a last price');

        expect(within(section).getByText('No market has a last price yet.')).toBeTruthy();
        expect(within(section).queryByRole('list')).toBeNull();
    });
});

describe('NewestMarketsCard', () => {
    it('renders newest rows for each chain with the multi-chain window and footnote', () => {
        const view = render(<NewestMarketsCard summary={merged} />);
        const section = card(view, 'Newest markets');
        const rendered = rows(section);

        expect(within(section).getByText('newest per chain')).toBeTruthy();
        expect(rendered.map((row) => row.textContent)).toEqual([
            'XCHAIN/BTCBitcoin listing #4no trade yet',
            'CARDRARE/BTCBitcoin listing #30.00002BTC',
            'PLGTEST/LTCLitecoin listing #10185no trade yet',
            'DOGE/PLGDOGEDogecoin listing #8no trade yet',
            'DOGE/XCHAINDogecoin listing #7no trade yet',
        ]);
        expect(within(section).getByText(
            'Rows carry no created time, so newest means highest listing id on each chain.',
        )).toBeTruthy();
    });

    it('uses the single-chain window and footnote', () => {
        const summary = mergeMarketStats([loaded('TBTC')]);
        const view = render(<NewestMarketsCard summary={summary} />);
        const section = card(view, 'Newest markets');

        expect(within(section).getByText('newest first')).toBeTruthy();
        expect(within(section).getByText(
            'Rows carry no created time, so newest means highest listing id.',
        )).toBeTruthy();
        expect(within(section).queryByText('newest per chain')).toBeNull();
    });

    it('renders its empty state', () => {
        const view = render(<NewestMarketsCard summary={{ coins: ['TBTC'], newest: [] }} />);
        const section = card(view, 'Newest markets');

        expect(within(section).getByText('No market is listed yet.')).toBeTruthy();
        expect(within(section).queryByRole('list')).toBeNull();
    });
});

describe('market list card boundaries', () => {
    it('renders nothing for null summaries', () => {
        const view = render(
            <>
                <PricedMarketsCard summary={null} />
                <NewestMarketsCard summary={null} />
            </>,
        );

        expect(view.container.innerHTML).toBe('');
    });

    it('uses decimal comparison and tokenized mobile spacing', () => {
        expect(source).toContain("compareDecimal(value, '0') > 0");
        expect(source).not.toMatch(/\bNumber\s*\(/u);
        expect(stylesheet).toContain('margin-top: var(--xc-space-2);');
        expect(stylesheet).not.toMatch(/margin-top:\s*\d/u);
    });
});
