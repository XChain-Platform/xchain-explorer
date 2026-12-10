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
import { resolve } from 'node:path';

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AreaChart, areaPath } from '../../../src/parts/landing/AreaChart.jsx';
import AreaChartDemo from '../../../src/style-guide/sections/landing/AreaChartDemo.jsx';
import { TOKEN_VALUES } from '../../../src/style-guide/sections/TokensSection.jsx';

vi.mock('../../../src/style-guide/kit.jsx', () => ({
    LiveExample: ({ children }) => children,
}));

const chartStyles = readFileSync(resolve(
    process.cwd(),
    'web/src/parts/landing/areaChart.module.css',
), 'utf8');
const demoSource = readFileSync(resolve(
    process.cwd(),
    'web/src/style-guide/sections/landing/AreaChartDemo.jsx',
), 'utf8');
const landingCardHeader = readFileSync(resolve(
    process.cwd(),
    'web/src/style-guide/sections/landing/LandingCardDemo.jsx',
), 'utf8').split('\n').slice(0, 9).join('\n');

const rising = [
    { t: '2026-01-01', value: 10 },
    { t: '2026-01-02', value: 20 },
    { t: '2026-01-03', value: 30 },
];

afterEach(cleanup);

describe('AreaChart', () => {
    it('uses the complete landing demo license header', () => {
        expect(demoSource.startsWith(landingCardHeader)).toBe(true);
    });

    it('has a style guide demo with one representative chart', () => {
        const view = render(<AreaChartDemo />);

        expect(view.getAllByRole('img')).toHaveLength(1);
        expect(view.getByRole('img', { name: 'Growth' })).toBeTruthy();
        expect(view.getByText('$30')).toBeTruthy();
        expect(view.getByText('$20')).toBeTruthy();
        expect(view.getByText('$10')).toBeTruthy();
    });

    it('shows the maximum, midpoint, and minimum labels for a rising series', () => {
        const view = render(
            <AreaChart
                points={rising}
                ariaLabel="Growth"
                formatValue={(value) => `$${value}`}
            />,
        );

        expect(view.getByText('$30')).toBeTruthy();
        expect(view.getByText('$20')).toBeTruthy();
        expect(view.getByText('$10')).toBeTruthy();
        expect(view.getByRole('img', { name: 'Growth' })).toBeTruthy();
    });

    it('shows one value label and a mid-height line for a flat series', () => {
        const view = render(
            <AreaChart
                points={[
                    { t: 1, value: 7 },
                    { t: 2, value: 7 },
                    { t: 3, value: 7 },
                ]}
                height={80}
                formatValue={(value) => `${value} units`}
                ariaLabel="Flat"
            />,
        );

        expect(view.getAllByText('7 units')).toHaveLength(1);
        expect(view.container.querySelector('polyline').getAttribute('points'))
            .toBe('0,40 50,40 100,40');
    });

    it('formats the first and last time labels', () => {
        const view = render(
            <AreaChart
                points={rising}
                formatTime={(time) => `Date: ${time}`}
                ariaLabel="Dates"
            />,
        );

        expect(view.getByText('Date: 2026-01-01')).toBeTruthy();
        expect(view.getByText('Date: 2026-01-03')).toBeTruthy();
        expect(view.queryByText('Date: 2026-01-02')).toBeNull();
    });

    it.each(['up', 'down', 'flat'])('applies the %s tone class', (tone) => {
        const view = render(<AreaChart points={rising} tone={tone} ariaLabel={tone} />);
        expect(view.getByRole('img').className.baseVal).toContain(tone);
    });

    it('uses only tokens listed in the style guide catalog', () => {
        const catalogTokens = new Set(TOKEN_VALUES.map(({ name }) => name));
        const chartTokens = chartStyles.match(/--xc-[a-z0-9-]+/gu) ?? [];

        expect(chartTokens.every((token) => catalogTokens.has(token))).toBe(true);
    });

    it('keeps at least space 2 between chart grid rows and columns', () => {
        expect(chartStyles).toMatch(/\.chartGrid\s*\{[^}]*gap:\s*var\(--xc-space-2\);/su);
    });

    it('shows the empty text with fewer than two points', () => {
        const view = render(
            <AreaChart points={[{ t: 1, value: 5 }]} emptyText="Waiting for history" />,
        );

        expect(view.getByText('Waiting for history')).toBeTruthy();
        expect(view.queryByRole('img')).toBeNull();
    });
});

describe('areaPath', () => {
    it('scales a three-point series across the full width and height', () => {
        expect(areaPath([
            { t: 1, value: 2 },
            { t: 2, value: 6 },
            { t: 3, value: 4 },
        ], 200, 100)).toEqual({
            line: '0,100 100,0 200,50',
            area: '0,100 0,100 100,0 200,50 200,100',
            min: 2,
            max: 6,
        });
    });
});
