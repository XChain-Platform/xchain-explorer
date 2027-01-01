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
import { cleanup, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { DispenserCharts } from '../../../src/pages/dispensers/DispenserCharts.jsx';
import { mergeSummaries } from '../../../src/pages/dispensers/dispenserSummary.js';
import { EXPLORER_ICONS } from '../../../src/style-guide/sections/IconsSection.jsx';
import fixture from '../../fixtures/dispenserSummary.json';

const ENTRIES = ['TLTC', 'TBTC', 'TDOGE'].map((coin) => ({ coin, summary: fixture[coin] }));

afterEach(cleanup);

describe('DispenserCharts', () => {
    it('uses named Lucide imports registered in the icon catalog', () => {
        const source = readFileSync(
            resolve(process.cwd(), 'web/src/pages/dispensers/DispenserCharts.jsx'),
            'utf8',
        );
        const importMatch = source.match(
            /import\s*\{([^}]*)\}\s*from\s*['"]lucide-react['"]/u,
        );
        const importedIcons = importMatch?.[1].split(',').map((name) => name.trim()).sort();
        const expectedIcons = ['BarChart3', 'CalendarClock', 'PieChart'];
        const catalogIcons = new Set(EXPLORER_ICONS.map(([name]) => name));

        expect(importedIcons).toEqual(expectedIcons);
        expect(expectedIcons.every((name) => catalogIcons.has(name))).toBe(true);
    });

    it('renders the merged weekly, status, and runway cards', () => {
        const summary = mergeSummaries(ENTRIES);
        const view = render(<DispenserCharts summary={summary} />);

        expect(view.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent))
            .toEqual(['Dispenses per week', 'Status', 'Expiry runway']);
        expect(view.getByText(
            'All time, Aug 25 to Dec 6; no dispenses in the last 14 days',
        )).toBeTruthy();

        const donut = view.getByRole('img', { name: 'Dispenser status' });
        expect(within(donut).getByText('31')).toBeTruthy();
        expect(within(donut).getByText('dispensers')).toBeTruthy();
        expect(view.getByText('8 close on Dec 24; 3 within 7 days')).toBeTruthy();
    });

    it('says so instead of an empty ring when there is no dispenser', () => {
        const summary = mergeSummaries(ENTRIES);
        const none = { ...summary, dispensers: { ...summary.dispensers, total: 0, by_status: {} } };
        const view = render(<DispenserCharts summary={none} />);

        expect(view.getByText('No dispensers yet')).toBeTruthy();
        expect(view.queryByRole('img', { name: 'Dispenser status' })).toBeNull();
    });

    it('shows the runway empty caption when no open dispenser expires soon', () => {
        const summary = mergeSummaries(ENTRIES);
        const emptyRunway = {
            ...summary,
            runway: { within_7d: 0, next_30d: 0, days: [] },
        };
        const view = render(<DispenserCharts summary={emptyRunway} />);

        expect(view.getByText('No open dispenser expires in the next 30 days')).toBeTruthy();
        expect(view.queryByText('8 close on Dec 24; 3 within 7 days')).toBeNull();
    });
});
