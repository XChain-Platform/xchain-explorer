// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SwapPairsCard } from '../../../src/pages/swaps/SwapPairsCard.jsx';

const FIVE_PAIRS = {
    top_pairs: [
        {
            rank: 1,
            coin: 'TDOGE',
            a_coin: 'DOGE',
            a_tick: 'DOGESWAP',
            b_coin: 'DOGE',
            b_tick: 'MGRTEST',
            swaps: 9,
            last_time: 1792791275,
        },
        {
            rank: 2,
            coin: 'TBTC',
            a_coin: 'BTC',
            a_tick: 'ONE',
            b_coin: 'BTC',
            b_tick: 'ALPHA',
            swaps: 1,
            last_time: 1792791275,
        },
        {
            rank: 3,
            coin: 'TLTC',
            a_coin: 'LTC',
            a_tick: null,
            b_coin: 'LTC',
            b_tick: 'BETA',
            swaps: 2,
            last_time: 1792791275,
        },
        {
            rank: 4,
            coin: 'TDOGE',
            a_coin: 'DOGE',
            a_tick: 'FOUR',
            b_coin: 'DOGE',
            b_tick: 'DELTA',
            swaps: 2,
            last_time: 1792791275,
        },
        {
            rank: 5,
            coin: 'TDOGE',
            a_coin: 'DOGE',
            a_tick: 'FIVE',
            b_coin: 'DOGE',
            b_tick: 'GAMMA',
            swaps: 2,
            last_time: 1792791275,
        },
    ],
};

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1796500000 * 1000);
    localStorage.setItem('xchain-explorer.pref.time', 'relative');
});

afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.useRealTimers();
});

describe('SwapPairsCard', () => {
    it('shows the three leading pairs with token links, recency and counts', () => {
        const view = render(<SwapPairsCard data={FIVE_PAIRS} max={3} />);
        const list = view.getByRole('list', { name: 'Most swapped pairs' });
        const rows = within(list).getAllByRole('listitem');

        expect(view.getByText('Most swapped pairs')).toBeTruthy();
        expect(view.getByText('all time')).toBeTruthy();
        expect(view.getByText(
            'Counts every offer in either direction, cancelled and invalid included.',
        )).toBeTruthy();
        expect(rows).toHaveLength(3);
        expect(rows.map((row) => within(row).getByText(/^[1-3]$/).textContent))
            .toEqual(['1', '2', '3']);

        const firstLinks = within(rows[0]).getAllByRole('link');
        expect(firstLinks.map((link) => link.getAttribute('href'))).toEqual([
            '/TDOGE/token/DOGESWAP',
            '/TDOGE/token/MGRTEST',
        ]);
        expect(within(rows[0]).getByText('last 43 days ago')).toBeTruthy();
        expect(within(rows[0]).getByText('9 swaps')).toBeTruthy();
        expect(within(rows[1]).getByText('1 swap')).toBeTruthy();

        const plainCoin = within(rows[2]).getByText('LTC');
        expect(plainCoin.closest('a')).toBeNull();
        expect(view.queryByText('FOUR')).toBeNull();
        expect(view.queryByText('FIVE')).toBeNull();
        expect(view.queryByText('needs new endpoint')).toBeNull();
    });

    it('shows the empty state', () => {
        const view = render(<SwapPairsCard data={{ top_pairs: [] }} />);

        expect(view.getByText('No swaps yet.')).toBeTruthy();
        expect(view.queryByRole('list')).toBeNull();
    });

    it('shows the loading state for null data', () => {
        const view = render(<SwapPairsCard data={null} />);
        const loading = view.getByText('Loading');

        expect(loading.getAttribute('aria-busy')).toBe('true');
        expect(view.queryByRole('list')).toBeNull();
    });
});
