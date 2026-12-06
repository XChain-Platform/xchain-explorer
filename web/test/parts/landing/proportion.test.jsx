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

import { DonutChart } from '../../../src/parts/landing/DonutChart.jsx';
import { SegmentBar } from '../../../src/parts/landing/SegmentBar.jsx';

const segments = [
    { key: 'open', label: 'Open', value: 3, color: 'var(--xc-success)' },
    { key: 'empty', label: 'Empty', value: 1, color: 'var(--xc-info)' },
    { key: 'invalid', label: 'Invalid', value: 0, color: 'var(--xc-danger-fg)' },
];

afterEach(cleanup);

describe('DonutChart', () => {
    it('skips zero arcs, sizes arcs by value, and renders the center text', () => {
        const view = render(
            <DonutChart
                segments={segments}
                centerValue="4"
                centerLabel="dispensers"
                ariaLabel="Dispenser status"
            />,
        );
        const chart = view.getByRole('img', { name: 'Dispenser status' });
        const arcs = chart.querySelectorAll('circle[data-segment]');
        const openLength = Number(arcs[0].getAttribute('stroke-dasharray').split(' ')[0]);
        const emptyLength = Number(arcs[1].getAttribute('stroke-dasharray').split(' ')[0]);

        expect(arcs).toHaveLength(2);
        expect(openLength).toBeGreaterThan(emptyLength * 2.9);
        expect(chart.textContent).toContain('4');
        expect(chart.textContent).toContain('dispensers');
    });

    it('lists only non-zero segments in the legend', () => {
        const view = render(
            <DonutChart
                segments={segments}
                centerValue="4"
                centerLabel="dispensers"
                ariaLabel="Dispenser status"
            />,
        );
        const legend = view.getByRole('list', { name: 'Dispenser status legend' });

        expect(within(legend).getAllByRole('listitem')).toHaveLength(2);
        expect(within(legend).getByText('Open')).toBeTruthy();
        expect(within(legend).getByText('3')).toBeTruthy();
        expect(within(legend).getByText('Empty')).toBeTruthy();
        expect(within(legend).queryByText('Invalid')).toBeNull();
    });
});

describe('SegmentBar', () => {
    it('skips zero segments and gives each segment its proportional width', () => {
        const view = render(<SegmentBar segments={segments} ariaLabel="Network status" />);
        const bar = view.getByRole('img', { name: 'Network status' });
        const parts = bar.querySelectorAll('[data-segment]');

        expect(parts).toHaveLength(2);
        expect(parts[0].style.width).toBe('75%');
        expect(parts[1].style.width).toBe('25%');
    });

    it('lists only non-zero segments and can hide the legend', () => {
        const view = render(<SegmentBar segments={segments} ariaLabel="Network status" />);
        const legend = view.getByRole('list', { name: 'Network status legend' });

        expect(within(legend).getAllByRole('listitem')).toHaveLength(2);
        expect(within(legend).getByText('Open')).toBeTruthy();
        expect(within(legend).getByText('3')).toBeTruthy();
        expect(within(legend).getByText('Empty')).toBeTruthy();
        expect(within(legend).queryByText('Invalid')).toBeNull();

        view.rerender(
            <SegmentBar segments={segments} ariaLabel="Network status" legend={false} />,
        );
        expect(view.queryByRole('list')).toBeNull();
    });
});
