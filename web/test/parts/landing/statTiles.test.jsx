// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { StatTiles } from '../../../src/parts/landing/StatTiles.jsx';

const items = [
    { key: '24h', value: 6, label: 'active, 24 hours' },
    { key: '7d', value: 16, label: 'active, 7 days' },
    { key: '30d', value: 21, label: 'active, 30 days' },
    { key: '90d', value: 86, label: 'active, 90 days' },
];

afterEach(cleanup);

describe('StatTiles', () => {
    it('renders values and labels in item order inside the labelled group', () => {
        const view = render(<StatTiles items={items} ariaLabel="Address activity windows" />);
        const group = view.getByRole('group', { name: 'Address activity windows' });

        expect(Array.from(group.children).map((tile) => tile.textContent)).toEqual([
            '6active, 24 hours',
            '16active, 7 days',
            '21active, 30 days',
            '86active, 90 days',
        ]);
    });

    it('renders plain div tiles when onSelect is not provided', () => {
        const view = render(<StatTiles items={items} ariaLabel="Activity" />);
        const group = view.getByRole('group', { name: 'Activity' });

        expect(view.queryAllByRole('button')).toHaveLength(0);
        expect(Array.from(group.children).every((tile) => tile.tagName === 'DIV')).toBe(true);
    });

    it('renders pressed buttons and applies the selected class', () => {
        const view = render(
            <StatTiles
                items={items}
                selectedKey="30d"
                onSelect={() => {}}
                ariaLabel="Activity"
            />,
        );
        const buttons = view.getAllByRole('button');
        const selected = within(view.getByRole('group')).getByRole('button', {
            name: '21 active, 30 days',
            pressed: true,
        });

        expect(buttons).toHaveLength(4);
        expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual([
            'false',
            'false',
            'true',
            'false',
        ]);
        expect(selected.className).toContain('selected');
    });

    it('calls onSelect with the clicked item key', () => {
        const onSelect = vi.fn();
        const view = render(
            <StatTiles items={items} onSelect={onSelect} ariaLabel="Activity" />,
        );

        fireEvent.click(view.getByRole('button', { name: '16 active, 7 days' }));

        expect(onSelect).toHaveBeenCalledTimes(1);
        expect(onSelect).toHaveBeenCalledWith('7d');
    });
});
