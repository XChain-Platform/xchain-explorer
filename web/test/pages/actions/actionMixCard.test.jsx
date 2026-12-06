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

import { ActionMixCard } from '../../../src/pages/actions/ActionMixCard.jsx';

const series = [
    { key: 'BTC', label: 'Bitcoin', color: 'var(--xc-warning)' },
    { key: 'LTC', label: 'Litecoin', color: 'var(--xc-info)' },
    { key: 'DOGE', label: 'Dogecoin', color: 'var(--xc-accent-primary)' },
];

const mix = {
    rows: [
        {
            action: 'PRICE',
            count: 840,
            parts: [
                { coin: 'BTC', label: 'Bitcoin', color: 'var(--xc-warning)', value: 40 },
                { coin: 'LTC', label: 'Litecoin', color: 'var(--xc-info)', value: 80 },
                { coin: 'DOGE', label: 'Dogecoin', color: 'var(--xc-accent-primary)', value: 720 },
            ],
        },
        {
            action: 'ANCHOR',
            count: 210,
            parts: [
                { coin: 'BTC', label: 'Bitcoin', color: 'var(--xc-warning)', value: 70 },
                { coin: 'LTC', label: 'Litecoin', color: 'var(--xc-info)', value: 70 },
                { coin: 'DOGE', label: 'Dogecoin', color: 'var(--xc-accent-primary)', value: 70 },
            ],
        },
        {
            action: 'ISSUE',
            count: 84,
            parts: [
                { coin: 'BTC', label: 'Bitcoin', color: 'var(--xc-warning)', value: 28 },
                { coin: 'LTC', label: 'Litecoin', color: 'var(--xc-info)', value: 28 },
                { coin: 'DOGE', label: 'Dogecoin', color: 'var(--xc-accent-primary)', value: 28 },
            ],
        },
    ],
    more: 11,
};

afterEach(cleanup);

describe('ActionMixCard', () => {
    it('renders the ranked rows with proportional segmented fills', () => {
        const view = render(<ActionMixCard mix={mix} series={series} />);
        const list = view.getByRole('list', { name: 'Action mix ranking' });
        const rows = within(list).getAllByRole('listitem');

        expect(view.getByRole('heading', { level: 3, name: 'Action mix' })).toBeTruthy();
        expect(view.getByText('last 30 days')).toBeTruthy();
        expect(rows).toHaveLength(3);
        expect(within(rows[0]).getByText('1')).toBeTruthy();
        expect(within(rows[1]).getByText('2')).toBeTruthy();
        expect(within(rows[2]).getByText('3')).toBeTruthy();
        expect(within(rows[0]).getByText('PRICE')).toBeTruthy();
        expect(within(rows[1]).getByText('ANCHOR')).toBeTruthy();
        expect(within(rows[2]).getByText('ISSUE')).toBeTruthy();
        expect(rows[0].querySelector('[data-action-fill="PRICE"]').style.width).toBe('100%');
        expect(rows[1].querySelector('[data-action-fill="ANCHOR"]').style.width).toBe('25%');

        rows.forEach((row) => {
            expect(row.querySelectorAll('[data-segment]')).toHaveLength(3);
        });
    });

    it('shows the multi-series legend and remaining type count', () => {
        const view = render(<ActionMixCard mix={mix} series={series} />);
        const legend = view.getByRole('list', { name: 'Action mix legend' });

        expect(within(legend).getAllByRole('listitem')).toHaveLength(3);
        expect(within(legend).getByText('Bitcoin')).toBeTruthy();
        expect(within(legend).getByText('Litecoin')).toBeTruthy();
        expect(within(legend).getByText('Dogecoin')).toBeTruthy();
        expect(view.getByText('11 more types')).toBeTruthy();
    });

    it('hides the legend for one series and uses the singular type label', () => {
        const view = render(
            <ActionMixCard
                mix={{ ...mix, more: 1 }}
                series={[series[0]]}
            />,
        );

        expect(view.queryByRole('list', { name: 'Action mix legend' })).toBeNull();
        expect(view.getByText('1 more type')).toBeTruthy();
    });

    it('renders unavailable and empty states', () => {
        const view = render(<ActionMixCard mix={null} series={series} />);

        expect(view.getByText('Unavailable right now')).toBeTruthy();
        expect(view.queryByRole('list', { name: 'Action mix ranking' })).toBeNull();

        view.rerender(<ActionMixCard mix={{ rows: [], more: 0 }} series={series} />);
        expect(view.getByText('No actions in the last 30 days')).toBeTruthy();
        expect(view.queryByRole('list', { name: 'Action mix ranking' })).toBeNull();
    });
});
