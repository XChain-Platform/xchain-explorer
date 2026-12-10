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
import { afterEach, describe, expect, it } from 'vitest';

import { MarketStatBand } from '../../../src/pages/markets/MarketStatBand.jsx';
import { mergeMarketStats } from '../../../src/pages/markets/marketStats.js';
import { MARKET_STATS, MARKET_STATS_ACTIVE_TDOGE } from '../../fixtures/marketStats.js';

afterEach(cleanup);

const COINS = ['TBTC', 'TLTC', 'TDOGE'];

function merged(overrides = {}) {
    return mergeMarketStats(COINS.map((coin) => ({
        coin,
        stats: overrides[coin] ?? MARKET_STATS[coin],
        error: null,
    })));
}

function cards(container) {
    return [...container.firstElementChild.children];
}

describe('MarketStatBand', () => {
    it('renders the four merged network statistics in order', () => {
        const view = render(<MarketStatBand summary={merged()} />);
        const statCards = cards(view.container);

        expect(statCards.map(card => card.firstElementChild.textContent)).toEqual([
            'Markets listed',
            'With a last price',
            'Active markets',
            'Order fills',
        ]);
        expect(statCards.map(card => card.children[1].textContent)).toEqual([
            '12',
            '6 of 12',
            '0 of 12',
            '10',
        ]);
        expect(within(statCards[1]).getByText('6 pairs have no trade yet')).toBeTruthy();
        expect(within(statCards[2]).getByText('No pair traded in the last 24 h')).toBeTruthy();
        expect(screen.getAllByText('all time')).toHaveLength(3);
        expect(screen.getByText('last 24 h')).toBeTruthy();
    });

    it('renders listed and fill splits in chain order', () => {
        render(<MarketStatBand summary={merged()} />);

        const listed = screen.getByRole('group', { name: 'Markets listed by chain' });
        const fills = screen.getByRole('group', { name: 'Order fills by chain' });

        expect([...listed.children].map(item => item.textContent)).toEqual(['4', '1', '7']);
        expect([...fills.children].map(item => item.textContent)).toEqual(['2', '0', '8']);
    });

    it('describes multiple active pairs', () => {
        render(<MarketStatBand summary={merged({ TDOGE: MARKET_STATS_ACTIVE_TDOGE })} />);

        expect(screen.getByText('2 pairs traded in the last 24 h')).toBeTruthy();
    });

    it('omits chain splits from a one-chain summary', () => {
        const summary = mergeMarketStats([{
            coin: 'TDOGE',
            stats: MARKET_STATS.TDOGE,
            error: null,
        }]);
        render(<MarketStatBand summary={summary} />);

        expect(screen.queryByRole('group', { name: 'Markets listed by chain' })).toBeNull();
        expect(screen.queryByRole('group', { name: 'Order fills by chain' })).toBeNull();
        expect(screen.getAllByText('all time')).toHaveLength(3);
    });

    it('renders nothing without a summary', () => {
        const view = render(<MarketStatBand summary={null} />);

        expect(view.container.firstChild).toBeNull();
    });
});
