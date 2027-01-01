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

        const geometry = () => [...defaultView.container.querySelectorAll(
            'rect[data-series-key]',
        )].map((rect) => ({
            series: rect.getAttribute('data-series-key'),
            x: Number(rect.getAttribute('x')),
            y: Number(rect.getAttribute('y')),
            width: Number(rect.getAttribute('width')),
            height: Number(rect.getAttribute('height')),
        }));
        const expectedGeometry = [
            { series: 'valid', x: 100, y: 109.46666666666667, width: 28, height: 6.533333333333333 },
            { series: 'failed', x: 100, y: 106.2, width: 28, height: 3.2666666666666666 },
            { series: 'valid', x: 248, y: 96.4, width: 28, height: 19.6 },
            { series: 'failed', x: 248, y: 86.6, width: 28, height: 9.8 },
            { series: 'valid', x: 396, y: 57.2, width: 28, height: 58.8 },
            { series: 'failed', x: 396, y: 18, width: 28, height: 39.2 },
            { series: 'valid', x: 544, y: 102.93333333333334, width: 28, height: 13.066666666666666 },
            { series: 'failed', x: 544, y: 96.4, width: 28, height: 6.533333333333333 },
        ];

        expect(geometry()).toEqual(expectedGeometry);

        defaultView.rerender(
            <BarChart
                bars={bars}
                series={series}
                ariaLabel="Dispenses per week"
                layout="stacked"
            />,
        );

        expect(geometry()).toEqual(expectedGeometry);
    });

    it.each(['stacked', 'grouped'])('keeps two years of weeks inside the plot and readable when %s', (layout) => {
        const weeks = Array.from({ length: 104 }, (_, index) => ({
            key: `week-${index}`, label: 'Dec 28', values: { valid: 12, failed: 1 },
        }));
        const view = renderChart({ bars: weeks, layout, tickEvery: 4 });
        const rects = [...view.container.querySelectorAll('rect[data-series-key]')];
        const left = rects.map((rect) => Number(rect.getAttribute('x')));
        const right = rects.map((rect, index) => left[index] + Number(rect.getAttribute('width')));
        expect(Math.min(...left)).toBeGreaterThanOrEqual(40);
        expect(Math.max(...right)).toBeLessThanOrEqual(632);
        const ticks = [...view.container.querySelectorAll('[data-tick-index]')].map((node) => Number(node.getAttribute('x')));
        expect(ticks.length).toBeGreaterThan(6);
        ticks.slice(1).forEach((x, index) => expect(x - ticks[index]).toBeGreaterThanOrEqual(44));
        expect(view.container.querySelectorAll('[data-total], [data-value]')).toHaveLength(0);
    });

    it('keeps at least eight units between neighboring slots', () => {
        const denseBars = Array.from({ length: 40 }, (_, index) => ({
            key: `slot-${index}`,
            label: `Slot ${index}`,
            values: { valid: index + 1, failed: index + 1 },
        }));

        for (const layout of ['stacked', 'grouped']) {
            const view = renderChart({ bars: denseBars, layout });
            const groups = [...view.container.querySelectorAll('[data-bar-key]')];
            const gaps = groups.slice(1).map((group, index) => {
                const previousRects = [...groups[index].querySelectorAll('rect[data-series-key]')];
                const currentRects = [...group.querySelectorAll('rect[data-series-key]')];
                const previousRight = Math.max(...previousRects.map((rect) => (
                    Number(rect.getAttribute('x')) + Number(rect.getAttribute('width'))
                )));
                const currentLeft = Math.min(...currentRects.map(
                    (rect) => Number(rect.getAttribute('x')),
                ));
                return currentLeft - previousRight;
            });

            expect(Math.min(...gaps), layout).toBeGreaterThanOrEqual(8 - 1e-9);
            view.unmount();
        }
    });
});
