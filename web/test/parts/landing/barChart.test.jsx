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

import { BarChart } from '../../../src/parts/landing/BarChart.jsx';

const series = [
    { key: 'valid', label: 'Valid', color: '#4ade80' },
    { key: 'failed', label: 'Failed', color: '#f87171' },
];

const bars = [
    { key: 'sep-7', label: 'Sep 7', values: { valid: 2, failed: 1 } },
    { key: 'sep-14', label: 'Sep 14', values: { valid: 6, failed: 3 } },
    { key: 'sep-21', label: 'Sep 21', values: { valid: 18, failed: 12 } },
    { key: 'sep-28', label: 'Sep 28', values: { valid: 4, failed: 2 } },
];

afterEach(cleanup);

function renderChart(props = {}) {
    return render(
        <BarChart
            bars={bars}
            series={series}
            ariaLabel="Dispenses per week"
            {...props}
        />,
    );
}

describe('BarChart', () => {
    it('renders one bar group per bar and one segment per non-zero value', () => {
        const view = renderChart();
        const chart = view.getByRole('img', { name: 'Dispenses per week' });

        expect(chart.querySelectorAll('[data-bar-key]')).toHaveLength(4);
        expect(chart.querySelectorAll('rect[data-series-key]')).toHaveLength(8);
        expect(chart.querySelector('[data-bar-key="sep-21"] title').textContent)
            .toBe('Sep 21: 18 valid, 12 failed');
    });

    it('scales segment heights in direct proportion to their values', () => {
        const view = renderChart();
        const chart = view.getByRole('img');
        const small = chart.querySelector('[data-bar-key="sep-7"] [data-series-key="valid"]');
        const large = chart.querySelector('[data-bar-key="sep-14"] [data-series-key="valid"]');
        const stacked = chart.querySelector('[data-bar-key="sep-21"] [data-series-key="failed"]');
        const bottom = chart.querySelector('[data-bar-key="sep-21"] [data-series-key="valid"]');

        expect(Number(large.getAttribute('height')) / Number(small.getAttribute('height')))
            .toBeCloseTo(3);
        expect(Number(stacked.getAttribute('height')) / Number(bottom.getAttribute('height')))
            .toBeCloseTo(12 / 18);
        expect(Number(bottom.getAttribute('y')) + Number(bottom.getAttribute('height')))
            .toBeCloseTo(116);
        expect(Number(stacked.getAttribute('y')) + Number(stacked.getAttribute('height')))
            .toBeCloseTo(Number(bottom.getAttribute('y')));
    });

    it('shows the total above every non-zero bar and can hide value labels', () => {
        const view = renderChart();

        expect([...view.container.querySelectorAll('[data-total]')].map((node) => node.textContent))
            .toEqual(['3', '9', '30', '6']);

        view.rerender(
            <BarChart
                bars={[{ key: 'empty', label: 'Empty', values: {} }, ...bars]}
                series={series}
                ariaLabel="Dispenses per week"
            />,
        );
        expect([...view.container.querySelectorAll('[data-total]')].map((node) => node.textContent))
            .toEqual(['3', '9', '30', '6']);

        view.rerender(
            <BarChart
                bars={bars}
                series={series}
                ariaLabel="Dispenses per week"
                valueLabels={false}
            />,
        );
        expect(view.container.querySelectorAll('[data-total]')).toHaveLength(0);
    });

    it('labels only every requested x-axis tick', () => {
        const view = renderChart({ tickEvery: 2 });
        const ticks = [...view.container.querySelectorAll('[data-tick-index]')];

        expect(ticks.map((tick) => tick.getAttribute('data-tick-index'))).toEqual(['0', '2']);
        expect(ticks.map((tick) => tick.textContent)).toEqual(['Sep 7', 'Sep 21']);
    });

    it('renders the legend below the chart and supports hiding it', () => {
        const view = renderChart();
        const legend = view.getByRole('list', { name: 'Chart legend' });

        expect(within(legend).getAllByRole('listitem').map((item) => item.textContent))
            .toEqual(['Valid', 'Failed']);
        expect(legend.previousElementSibling).toBe(view.getByRole('img'));

        view.rerender(
            <BarChart
                bars={bars}
                series={series}
                ariaLabel="Dispenses per week"
                legend={false}
            />,
        );
        expect(view.queryByRole('list', { name: 'Chart legend' })).toBeNull();
    });

    it('shows the configured empty text instead of an svg when all values are zero', () => {
        const zeroBars = bars.map((bar) => ({
            ...bar,
            values: { valid: 0, failed: 0 },
        }));
        const view = renderChart({ bars: zeroBars, emptyText: 'Nothing recorded' });

        expect(view.getByText('Nothing recorded')).toBeTruthy();
        expect(view.queryByRole('img')).toBeNull();
        expect(view.queryByRole('list', { name: 'Chart legend' })).toBeNull();
    });

    it('renders series side by side in grouped mode using the largest single value', () => {
        const groupedBars = bars.map((bar, index) => index === 0
            ? { ...bar, values: { valid: 2, failed: 0 } }
            : bar);
        const view = renderChart({ bars: groupedBars, layout: 'grouped' });
        const chart = view.getByRole('img');
        const firstGroup = chart.querySelector('[data-bar-key="sep-7"]');
        const firstRects = [...firstGroup.querySelectorAll('rect[data-series-key]')];
        const secondGroupFirst = chart.querySelector(
            '[data-bar-key="sep-14"] [data-series-key="valid"]',
        );
        const six = secondGroupFirst;
        const eighteen = chart.querySelector('[data-bar-key="sep-21"] [data-series-key="valid"]');
        const innerGap = Number(firstRects[1].getAttribute('x'))
            - Number(firstRects[0].getAttribute('x')) - Number(firstRects[0].getAttribute('width'));
        const slotGap = Number(secondGroupFirst.getAttribute('x'))
            - Number(firstRects[1].getAttribute('x')) - Number(firstRects[1].getAttribute('width'));

        expect(chart.querySelectorAll('rect[data-series-key]')).toHaveLength(8);
        expect(innerGap).toBeGreaterThan(0);
        expect(slotGap).toBeGreaterThan(innerGap);
        expect(Number(eighteen.getAttribute('height')) / Number(six.getAttribute('height')))
            .toBeCloseTo(3);
        expect(Number(eighteen.getAttribute('height'))).toBeCloseTo(18 / 20 * 98);
        expect(firstGroup.querySelector('title').textContent).toBe('Sep 7: 2 valid, 0 failed');
        expect([...firstGroup.querySelectorAll('[data-value]')].map((node) => node.textContent))
            .toEqual(['2']);
    });

    it('keeps explicit stacked layout output identical to the default', () => {
        const defaultView = renderChart();
        const defaultMarkup = defaultView.container.innerHTML;

        defaultView.rerender(
            <BarChart
                bars={bars}
                series={series}
                ariaLabel="Dispenses per week"
                layout="stacked"
            />,
        );

        expect(defaultView.container.innerHTML).toBe(defaultMarkup);
    });
});
