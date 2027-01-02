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
import { MarketActivityCard } from '../../../src/pages/markets/MarketActivityCard.jsx';
import styles from '../../../src/pages/markets/marketActivityCard.module.css';
import pairStyles from '../../../src/pages/markets/marketPairList.module.css';
import { mergeMarketStats } from '../../../src/pages/markets/marketStats.js';
import { MARKET_STATS, MARKET_STATS_ACTIVE_TDOGE } from '../../fixtures/marketStats.js';

const COINS = ['TBTC', 'TLTC', 'TDOGE'];

function merged(tdoge = MARKET_STATS.TDOGE) {
    return mergeMarketStats(COINS.map((coin) => ({
        coin,
        stats: coin === 'TDOGE' ? tdoge : MARKET_STATS[coin],
        error: null,
    })));
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(MARKET_STATS.TDOGE.tip.time * 1000));
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    localStorage.clear();
});

describe('MarketActivityCard', () => {
    it('renders honest empty states, the all-time fallback, and zero chain volumes', () => {
        const view = render(<MarketActivityCard summary={merged()} />);
        const emptyStates = view.container.querySelectorAll(`.${styles.emptyState}`);

        expect(screen.getByRole('heading', { name: 'Top markets by volume' })).toBeTruthy();
        expect(screen.getByText('last 24 h')).toBeTruthy();
        expect(emptyStates).toHaveLength(2);
        expect(within(emptyStates[0]).getByText(
            'No market traded in the last 24 hours',
        )).toBeTruthy();
        expect(within(emptyStates[0]).getByText(/^Last trade, all time/).textContent)
            .toBe('Last trade, all time: VILLAR/CHIGUIREITOR at 2 (1 VILLAR, sell), 63 days ago.');
        expect(within(emptyStates[0]).getAllByRole('link').map(({ textContent }) => textContent))
            .toEqual(['VILLAR', 'CHIGUIREITOR', 'VILLAR']);
        expect(within(emptyStates[1]).getByText(
            'Biggest movers: every 24 h change is 0',
        )).toBeTruthy();
        expect(within(emptyStates[1]).getByText(
            'Movers appear here once a pair trades twice inside 24 hours.',
        )).toBeTruthy();
        expect(screen.getByLabelText('Bitcoin 0')).toBeTruthy();
        expect(screen.getByLabelText('Litecoin 0')).toBeTruthy();
        expect(screen.getByLabelText('Dogecoin 0')).toBeTruthy();
    });

    it('ranks active volume and movers with values, units, and tones', () => {
        const summary = merged(MARKET_STATS_ACTIVE_TDOGE);
        const view = render(<MarketActivityCard summary={summary} />);
        const lists = screen.getAllByRole('list');
        const volumeItems = within(lists[0]).getAllByRole('listitem');
        const moverItems = within(lists[1]).getAllByRole('listitem');

        expect(view.container.querySelectorAll(`.${styles.emptyState}`)).toHaveLength(0);
        expect(volumeItems.map((item) => item.textContent)).toEqual([
            'VILLAR/CHIGUIREITOR24 h change +25%12.5CHIGUIREITOR',
            'SWAPTEST/DOGE24 h change -10%4DOGE',
        ]);
        expect(moverItems.map((item) => item.textContent)).toEqual([
            'VILLAR/CHIGUIREITORlast price 2 CHIGUIREITOR+25%',
            'SWAPTEST/DOGElast price 3 DOGE-10%',
        ]);
        expect(within(moverItems[0]).getByText('+25%').classList.contains(
            pairStyles.up,
        )).toBe(true);
        expect(within(moverItems[1]).getByText('-10%').classList.contains(
            pairStyles.down,
        )).toBe(true);
        expect(screen.getByLabelText('Dogecoin 4')).toBeTruthy();
    });

    it('states when no market has ever traded', () => {
        const summary = { ...merged(), lastTrade: null };

        render(<MarketActivityCard summary={summary} />);

        expect(screen.getByText('No market has traded yet.')).toBeTruthy();
    });

    it('renders nothing without a summary', () => {
        const view = render(<MarketActivityCard summary={null} />);

        expect(view.container.firstChild).toBeNull();
    });
});
