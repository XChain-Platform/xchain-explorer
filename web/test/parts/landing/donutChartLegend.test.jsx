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

const segments = [
    { key: 'fees', label: 'Fees', value: 7, color: 'var(--xc-success)' },
    { key: 'delegation', label: 'Delegation', value: 3, color: 'var(--xc-info)' },
];

afterEach(cleanup);

function renderChart(props = {}) {
    return render(
        <DonutChart
            segments={segments}
            centerValue="10"
            centerLabel="rewards"
            ariaLabel="Rewards by type"
            {...props}
        />,
    );
}

describe('DonutChart legend', () => {
    it('renders arcs and center text without segment labels when the legend is hidden', () => {
        const view = renderChart({ legend: false });
        const chart = view.getByRole('img', { name: 'Rewards by type' });

        expect(chart.querySelectorAll('circle[data-segment]')).toHaveLength(2);
        expect(within(chart).getByText('10')).toBeTruthy();
        expect(within(chart).getByText('rewards')).toBeTruthy();
        expect(view.queryByText('Fees')).toBeNull();
        expect(view.queryByText('Delegation')).toBeNull();
        expect(view.queryByRole('list', { name: 'Rewards by type legend' })).toBeNull();
    });

    it('renders the legend by default', () => {
        const view = renderChart();
        const legend = view.getByRole('list', { name: 'Rewards by type legend' });

        expect(within(legend).getByText('Fees')).toBeTruthy();
        expect(within(legend).getByText('Delegation')).toBeTruthy();
    });
});
