// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { MeterGrid } from '../../../src/parts/landing/MeterGrid.jsx';

const items = [
    { key: 'partial', label: 'Partial', value: 25, max: 100, sub: '25 of 100' },
    { key: 'no-max', label: 'No maximum', value: 10, max: 0, sub: 'No range' },
    { key: 'capped', label: 'Capped', value: 150, max: 100, sub: '150 of 100' },
];

afterEach(cleanup);

describe('MeterGrid', () => {
    it('renders one labelled box and subline per item', () => {
        const view = render(<MeterGrid items={items} />);
        const grid = view.container.firstElementChild;

        expect(grid.children).toHaveLength(items.length);
        expect(view.getByText('Partial')).toBeTruthy();
        expect(view.getByText('No maximum')).toBeTruthy();
        expect(view.getByText('Capped')).toBeTruthy();
        expect(view.getByText('25 of 100')).toBeTruthy();
        expect(view.getByText('No range')).toBeTruthy();
        expect(view.getByText('150 of 100')).toBeTruthy();
    });

    it('sets fill widths, including a zero maximum and a value above maximum', () => {
        const view = render(<MeterGrid items={items} />);

        expect(view.getByRole('meter', { name: 'Partial' }).firstElementChild.style.width)
            .toBe('25%');
        expect(view.getByRole('meter', { name: 'No maximum' }).firstElementChild.style.width)
            .toBe('0%');
        expect(view.getByRole('meter', { name: 'Capped' }).firstElementChild.style.width)
            .toBe('100%');
    });

    it('exposes each meter value, minimum, maximum, and label', () => {
        const view = render(<MeterGrid items={items} />);

        items.forEach((item) => {
            const meter = view.getByRole('meter', { name: item.label });
            expect(meter.getAttribute('aria-valuenow')).toBe(String(item.value));
            expect(meter.getAttribute('aria-valuemin')).toBe('0');
            expect(meter.getAttribute('aria-valuemax')).toBe(String(item.max));
            expect(meter.getAttribute('aria-label')).toBe(item.label);
        });
    });
});
