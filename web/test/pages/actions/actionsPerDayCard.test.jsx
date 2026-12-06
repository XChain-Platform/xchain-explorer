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

import { ActionsPerDayCard } from '../../../src/pages/actions/ActionsPerDayCard.jsx';

const days = Array.from({ length: 30 }, (_, index) => ({
    t: 1_764_806_400 + index * 86_400,
    label: `Dec ${index + 1}`,
    values: {
        bitcoin: index + 1,
        litecoin: index + 2,
        dogecoin: index + 3,
    },
}));

const series = [
    { key: 'bitcoin', label: 'Bitcoin', color: '#e07f0a' },
    { key: 'litecoin', label: 'Litecoin', color: '#6e93d6' },
    { key: 'dogecoin', label: 'Dogecoin', color: '#ae9223' },
];

const stylesheet = readFileSync(
    'web/src/pages/actions/actionsPerDayCard.module.css',
    'utf8',
);

afterEach(cleanup);

describe('ActionsPerDayCard', () => {
    it('renders the 30-day stacked chart, heading, window, legend, and caption', () => {
        const view = render(
            <ActionsPerDayCard
                days={days}
                series={series}
                caption="PRICE oracle rounds make most days."
            />,
        );
        const chart = view.getByRole('img', { name: 'Actions per day, last 30 days' });
        const legend = view.getByRole('list', { name: 'Chart legend' });
        const firstBar = chart.querySelector(`[data-bar-key="${days[0].t}"]`);
        const segments = [...firstBar.querySelectorAll('rect[data-series-key]')];

        expect(view.getByRole('heading', { name: 'Actions per day' })).toBeTruthy();
        expect(view.getByText('last 30 days')).toBeTruthy();
        expect(chart.querySelectorAll('[data-bar-key]')).toHaveLength(30);
        expect(chart.querySelectorAll('rect[data-series-key]')).toHaveLength(90);
        expect(segments.map((segment) => segment.getAttribute('data-series-key')))
            .toEqual(['bitcoin', 'litecoin', 'dogecoin']);
        expect(Number(segments[1].getAttribute('y')) + Number(segments[1].getAttribute('height')))
            .toBeCloseTo(Number(segments[0].getAttribute('y')));
        expect(Number(segments[2].getAttribute('y')) + Number(segments[2].getAttribute('height')))
            .toBeCloseTo(Number(segments[1].getAttribute('y')));
        expect(within(legend).getAllByRole('listitem').map((item) => item.textContent))
            .toEqual(['Bitcoin', 'Litecoin', 'Dogecoin']);
        expect(view.getByText('PRICE oracle rounds make most days.')).toBeTruthy();
    });

    it('keeps token spacing between the chart and caption', () => {
        const captionRule = stylesheet.match(/\.caption\s*\{[^}]*\}/)?.[0];

        expect(captionRule).toMatch(
            /margin-block-start:\s*var\(--xc-space-2\)/,
        );
    });

    it('hides the legend for a single series', () => {
        const view = render(
            <ActionsPerDayCard
                days={days}
                series={[series[0]]}
                caption={null}
            />,
        );

        expect(view.getByRole('img', { name: 'Actions per day, last 30 days' })).toBeTruthy();
        expect(view.queryByRole('list', { name: 'Chart legend' })).toBeNull();
    });

    it('shows the unavailable state when days are null', () => {
        const view = render(
            <ActionsPerDayCard
                days={null}
                series={series}
                caption={null}
            />,
        );

        expect(view.getByText('Unavailable right now')).toBeTruthy();
        expect(view.queryByRole('img', { name: 'Actions per day, last 30 days' })).toBeNull();
    });
});
