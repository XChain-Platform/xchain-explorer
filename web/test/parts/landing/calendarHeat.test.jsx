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
import { afterEach, describe, expect, it } from 'vitest';

import {
    CalendarHeat,
    calendarCells,
    heatLevel,
} from '../../../src/parts/landing/CalendarHeat.jsx';

function dayRange(firstDay, count) {
    const first = new Date(`${firstDay}T00:00:00Z`);
    return Array.from({ length: count }, (_, index) => {
        const date = new Date(first);
        date.setUTCDate(first.getUTCDate() + index);
        return { day: date.toISOString().slice(0, 10), value: index % 9 };
    });
}

const stylesheet = readFileSync(
    resolve(process.cwd(), 'web/src/parts/landing/calendarHeat.module.css'),
    'utf8',
);

afterEach(cleanup);

describe('heatLevel', () => {
    it('returns the zero, first, middle, and maximum levels', () => {
        expect(heatLevel(0, 8)).toBe(0);
        expect(heatLevel(1, 8)).toBe(1);
        expect(heatLevel(4, 8)).toBe(2);
        expect(heatLevel(8, 8)).toBe(4);
    });
});

describe('calendarCells', () => {
    it('starts a Wednesday span in column zero and row three', () => {
        const [first] = calendarCells(dayRange('2026-08-26', 4));

        expect(first).toMatchObject({ column: 0, row: 3, day: '2026-08-26' });
    });
});

describe('CalendarHeat', () => {
    it('uses catalogued tokens for the heat palette', () => {
        expect(stylesheet).not.toMatch(/--xc-(?:accent-primary|surface-raised)\b/u);
        expect(stylesheet).toContain('var(--xc-brand-blue)');
        expect(stylesheet).toContain('var(--xc-card-bg)');
    });

    it('labels represented months at their first Sunday', () => {
        const view = render(
            <CalendarHeat
                days={dayRange('2026-08-27', 100)}
                ariaLabel="Reward days"
            />,
        );
        const labels = [...view.getByRole('img').querySelectorAll('[data-month-label]')]
            .map((label) => label.textContent);

        expect(labels).toEqual(['Aug', 'Sep', 'Oct', 'Nov']);
    });

    it('renders the none-to-most legend', () => {
        const view = render(
            <CalendarHeat days={dayRange('2026-08-27', 7)} ariaLabel="Reward days" />,
        );

        expect(view.getByText('none')).toBeTruthy();
        expect(view.getByText('most')).toBeTruthy();
    });
});
