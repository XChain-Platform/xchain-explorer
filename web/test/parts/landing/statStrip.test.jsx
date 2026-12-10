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
import { afterEach, describe, expect, it } from 'vitest';

import { StatStrip } from '../../../src/parts/landing/StatStrip.jsx';

function TestIcon({ size, ...props }) {
    return <svg width={size} height={size} {...props} />;
}

const items = [
    { key: 'swaps', icon: TestIcon, value: '16', label: 'swaps', window: 'all time' },
    { key: 'open', icon: TestIcon, value: '0', label: 'open now' },
    { key: 'matches', icon: TestIcon, value: '5', label: 'matches', window: 'all time' },
];

const chains = [
    { coin: 'TBTC', value: '1' },
    { coin: 'TLTC', value: '1' },
    { coin: 'TDOGE', value: '14' },
];

afterEach(cleanup);

describe('StatStrip', () => {
    it('renders items in order with values, labels, windows, and accessible icons', () => {
        const view = render(<StatStrip items={items} ariaLabel="Swap statistics" />);
        const group = view.getByRole('group', { name: 'Swap statistics' });
        const renderedItems = group.querySelectorAll('[class*="item"]');

        expect(renderedItems).toHaveLength(3);
        expect([...renderedItems].map((item) => item.textContent)).toEqual([
            '16swapsall time',
            '0open now',
            '5matchesall time',
        ]);
        expect(within(renderedItems[1]).queryByText('all time')).toBeNull();
        expect(renderedItems[1].querySelectorAll('svg')).toHaveLength(1);
        expect(renderedItems[0].querySelector('svg').getAttribute('aria-hidden')).toBe('true');
        expect(renderedItems[0].querySelector('svg').getAttribute('width')).toBe('16');
        expect(renderedItems[0].querySelectorAll('svg')[1].classList.contains('lucide-clock'))
            .toBe(true);
    });

    it('renders named chain entries in the supplied order', () => {
        const view = render(
            <StatStrip items={[]} chains={chains} ariaLabel="Chain statistics" />,
        );
        const group = view.getByRole('group', { name: 'Chain statistics' });
        const renderedChains = group.querySelectorAll('[class*="chain_"]');

        expect([...renderedChains].map((chain) => chain.textContent)).toEqual([
            'Bitcoin1',
            'Litecoin1',
            'Dogecoin14',
        ]);
        expect(within(group).getAllByRole('img').map((badge) => badge.getAttribute('aria-label')))
            .toEqual(['TBTC', 'TLTC', 'TDOGE']);
    });

    it('omits chain entries for an empty chain list and renders the note', () => {
        const view = render(
            <StatStrip
                items={items.slice(0, 1)}
                note={<span>Counts include completed swaps</span>}
                ariaLabel="Summary"
            />,
        );
        const group = view.getByRole('group', { name: 'Summary' });

        expect(within(group).queryByText(/Bitcoin|Litecoin|Dogecoin/)).toBeNull();
        expect(within(group).getByText('Counts include completed swaps')).toBeTruthy();
        expect(within(group).queryByRole('img')).toBeNull();
    });

    it('replaces all content with the busy Loading state', () => {
        const view = render(
            <StatStrip
                items={items}
                chains={chains}
                note="Ready"
                loading
                ariaLabel="Swap statistics"
            />,
        );
        const group = view.getByRole('group', { name: 'Swap statistics' });
        const loading = within(group).getByText('Loading');

        expect(loading.getAttribute('aria-busy')).toBe('true');
        expect(group.textContent).toBe('Loading');
        expect(within(group).queryByRole('img')).toBeNull();
    });
});
