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
import { afterEach, describe, expect, it } from 'vitest';

import { TabBar } from '../../src/parts/TabBar.jsx';

afterEach(cleanup);

describe('TabBar More list', () => {
    it('lists every tab by group even when the strip has room', () => {
        const items = [
            { id: 'overview', label: 'Overview', group: 'summary', groupLabel: 'Summary' },
            { id: 'history', label: 'History', group: 'activity', groupLabel: 'Activity' },
            { id: 'subtokens', label: 'Subtokens', group: 'assets', groupLabel: 'Assets' },
        ];
        const view = render(<TabBar items={items} value="overview" />);

        fireEvent.click(view.getByRole('button', { name: /More/ }));
        const panel = view.getByRole('dialog', { name: 'All sections' });

        expect(within(panel).getByText('Summary')).toBeTruthy();
        expect(within(panel).getByText('Activity')).toBeTruthy();
        expect(within(panel).getByText('Assets')).toBeTruthy();
        expect(within(panel).getByRole('button', { name: 'Overview' })).toBeTruthy();
        expect(within(panel).getByRole('button', { name: 'History' })).toBeTruthy();
        expect(within(panel).getByRole('button', { name: 'Subtokens' })).toBeTruthy();
    });

    it('keeps every tab in the strip while the More panel is filtered', () => {
        const items = [
            { id: 'overview', label: 'Overview' },
            { id: 'history', label: 'History' },
            { id: 'subtokens', label: 'Subtokens' },
        ];
        const view = render(<TabBar items={items} value="overview" defaultMoreOpen />);

        fireEvent.change(view.getByRole('searchbox', { name: 'Find a section' }), {
            target: { value: 'hist' },
        });

        expect(view.getAllByRole('tab')).toHaveLength(items.length);
        expect(view.getByRole('button', { name: 'History' })).toBeTruthy();
        expect(view.queryByRole('button', { name: 'Subtokens' })).toBeNull();
    });
});
