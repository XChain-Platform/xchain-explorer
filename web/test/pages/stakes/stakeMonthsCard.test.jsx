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

import { StakeMonthsCard } from '../../../src/pages/stakes/StakeMonthsCard.jsx';
import { EXPLORER_ICONS } from '../../../src/style-guide/sections/IconsSection.jsx';
import { TOKEN_VALUES } from '../../../src/style-guide/sections/TokensSection.jsx';

afterEach(cleanup);

describe('StakeMonthsCard', () => {
    it('catalogs its icon and color tokens in the style guide', () => {
        expect(EXPLORER_ICONS.map(([name]) => name)).toContain('ChartColumn');
        expect(TOKEN_VALUES.find(({ name }) => name === '--xc-info')).toMatchObject({
            light: '#1A7BAC',
            dark: '#4AA8D8',
        });
        expect(TOKEN_VALUES.find(({ name }) => name === '--xc-warning')).toMatchObject({
            light: '#A8500A',
            dark: '#F59E0B',
        });
    });

    it('renders the monthly window, grouped bars, legend, and inactivity note', () => {
        const view = render(<StakeMonthsCard months={[
            { month: '2026-08', stakes: 6, unstakes: 1 },
            { month: '2026-09', stakes: 13, unstakes: 5 },
            { month: '2026-10', stakes: 1, unstakes: 1 },
            { month: '2026-11', stakes: 0, unstakes: 0 },
            { month: '2026-12', stakes: 0, unstakes: 0 },
        ]} />);

        expect(view.getByRole('heading', {
            level: 3,
            name: 'Stakes and unstakes by month',
        })).toBeTruthy();
        expect(view.getByText('Aug to Dec, UTC')).toBeTruthy();
        const chart = view.getByRole('img', { name: 'Stake and unstake actions per month' });
        expect(chart.querySelectorAll('[data-bar-key]')).toHaveLength(5);
        expect(chart.querySelectorAll('rect[data-series-key]')).toHaveLength(10);
        expect([...chart.querySelectorAll('[data-bar-key]')].map((bar) => bar.getAttribute(
            'data-bar-key',
        ))).toEqual(['2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
        const legend = view.getByRole('list', { name: 'Chart legend' });
        expect(within(legend).getAllByRole('listitem').map((item) => item.textContent))
            .toEqual(['stake actions', 'unstake actions']);
        expect(view.getByText('Nothing since October.')).toBeTruthy();
        expect(view.queryByText(/series endpoint/)).toBeNull();
    });

    it('includes years in a window that crosses a year boundary', () => {
        const view = render(<StakeMonthsCard months={[
            { month: '2025-11', stakes: 1, unstakes: 0 },
            { month: '2025-12', stakes: 0, unstakes: 0 },
            { month: '2026-01', stakes: 0, unstakes: 1 },
            { month: '2026-02', stakes: 0, unstakes: 0 },
        ]} />);

        expect(view.getByText('Nov 2025 to Feb 2026, UTC')).toBeTruthy();
        expect(view.getByText('Nothing since January.')).toBeTruthy();
    });

    it('includes the year in the inactivity note when it differs from the final month', () => {
        const view = render(<StakeMonthsCard months={[
            { month: '2025-12', stakes: 1, unstakes: 0 },
            { month: '2026-01', stakes: 0, unstakes: 0 },
        ]} />);

        expect(view.getByText('Nothing since December 2025.')).toBeTruthy();
    });

    it('renders a one-month window', () => {
        const view = render(<StakeMonthsCard months={[
            { month: '2026-12', stakes: 2, unstakes: 1 },
        ]} />);

        expect(view.getByText('Dec, UTC')).toBeTruthy();
    });

    it('omits the inactivity note when the final month has activity', () => {
        const view = render(<StakeMonthsCard months={[
            { month: '2026-11', stakes: 2, unstakes: 0 },
            { month: '2026-12', stakes: 0, unstakes: 1 },
        ]} />);

        expect(view.queryByText(/Nothing since/)).toBeNull();
    });

    it('renders the empty state without a window', () => {
        const view = render(<StakeMonthsCard months={[]} />);

        expect(view.getByText('No stake or unstake actions yet')).toBeTruthy();
        expect(view.queryByText(/UTC/)).toBeNull();
        expect(view.queryByRole('img', { name: 'Stake and unstake actions per month' })).toBeNull();
    });

    it('renders a single muted loading line instead of the chart', () => {
        const view = render(<StakeMonthsCard months={null} />);
        const loading = view.getByText('Loading');

        expect(loading.getAttribute('aria-busy')).toBe('true');
        expect(loading.style.color).toBe('var(--xc-text-muted)');
        expect(view.getAllByText('Loading')).toHaveLength(1);
        expect(view.queryByRole('img', { name: 'Stake and unstake actions per month' })).toBeNull();
        expect(view.queryByRole('list', { name: 'Chart legend' })).toBeNull();
        expect(view.queryByText(/UTC/)).toBeNull();
    });
});
