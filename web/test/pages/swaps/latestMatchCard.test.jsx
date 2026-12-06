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
import { LatestMatchCard } from '../../../src/pages/swaps/LatestMatchCard.jsx';

const latestMatch = {
    coin: 'TDOGE',
    action_index: '5685',
    block_index: 68017543,
    block_time: 1792791533,
    give_action_index: '5682',
    get_action_index: '5681',
    give_coin: 'DOGE',
    give_tick: 'MGRTEST',
    give_amount: '1',
    get_coin: 'DOGE',
    get_tick: 'DOGESWAP',
    get_amount: '1',
    give_ownership: false,
    get_ownership: false,
    memo: 'QA rematch 46 B',
};

function valueFor(view, label) {
    return view.getByText(label).nextElementSibling.textContent;
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1796500000 * 1000);
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    localStorage.clear();
});

describe('LatestMatchCard', () => {
    it('renders the latest match flow, details, age, and destination', () => {
        const view = render(<LatestMatchCard data={{ latest_match: latestMatch }} />);
        const card = view.getByRole('heading', { level: 3, name: 'Latest match' })
            .closest('section');

        expect(within(card).getByText('43 days ago')).toBeTruthy();
        expect(within(card).getByRole('img', { name: 'TDOGE' })).toBeTruthy();
        expect(within(card).getAllByText('1')).toHaveLength(2);
        expect(within(card).getByText('for')).toBeTruthy();
        expect(within(card).getByRole('link', { name: 'MGRTEST' }).getAttribute('href'))
            .toBe('/TDOGE/token/MGRTEST');
        expect(within(card).getByRole('link', { name: 'DOGESWAP' }).getAttribute('href'))
            .toBe('/TDOGE/token/DOGESWAP');
        expect(valueFor(view, 'Offers')).toBe('5682 and 5681');
        expect(valueFor(view, 'Memo')).toBe('QA rematch 46 B');
        expect(valueFor(view, 'Block')).toBe('68,017,543');
        expect(valueFor(view, 'Chain')).toBe('Dogecoin');
        expect(within(card).getByRole('link', { name: 'View match' }).getAttribute('href'))
            .toBe('/TDOGE/action/5685');
        expect(card.textContent).not.toContain('needs new endpoint');
    });

    it('renders missing memo, ownership, and a coin-only leg', () => {
        const view = render(<LatestMatchCard data={{
            latest_match: {
                ...latestMatch,
                memo: null,
                give_ownership: true,
                get_tick: null,
            },
        }} />);

        expect(view.getByText('None')).toBeTruthy();
        expect(view.getByText('ownership of')).toBeTruthy();
        expect(view.getByText('DOGE')).toBeTruthy();
        expect(view.queryByRole('link', { name: 'DOGESWAP' })).toBeNull();
    });

    it('renders the no-match state without a window', () => {
        const view = render(<LatestMatchCard data={{ latest_match: null }} />);
        const card = view.getByRole('heading', { level: 3, name: 'Latest match' })
            .closest('section');

        expect(within(card).getByText('No swap has matched yet.')).toBeTruthy();
        expect(within(card).queryByText('43 days ago')).toBeNull();
    });

    it('renders the busy loading state without a window', () => {
        const view = render(<LatestMatchCard data={null} />);
        const card = view.getByRole('heading', { level: 3, name: 'Latest match' })
            .closest('section');
        const loading = within(card).getByText('Loading');

        expect(loading.getAttribute('aria-busy')).toBe('true');
        expect(within(card).queryByText('43 days ago')).toBeNull();
    });
});
