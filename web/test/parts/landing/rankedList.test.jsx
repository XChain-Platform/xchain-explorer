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

import { RankedList } from '../../../src/parts/landing/RankedList.jsx';

afterEach(cleanup);

describe('RankedList', () => {
    it('renders ascending ranks and every item field', () => {
        const view = render(
            <RankedList
                ariaLabel="Newest entries"
                items={[
                    {
                        key: 'alpha',
                        primary: <a href="#alpha">Alpha</a>,
                        secondary: 'First seen today',
                        extra: <span data-testid="activity-bar">Activity</span>,
                        value: '3 hours ago',
                    },
                    {
                        key: 'bravo',
                        primary: 'Bravo',
                        secondary: 'First seen yesterday',
                        value: '1 day ago',
                    },
                ]}
            />,
        );
        const list = view.getByRole('list', { name: 'Newest entries' });
        const rows = within(list).getAllByRole('listitem');

        expect(rows).toHaveLength(2);
        expect(within(rows[0]).getByText('1')).toBeTruthy();
        expect(within(rows[1]).getByText('2')).toBeTruthy();
        expect(within(rows[0]).getByRole('link', { name: 'Alpha' })).toBeTruthy();
        expect(within(rows[0]).getByText('First seen today')).toBeTruthy();
        expect(within(rows[0]).getByTestId('activity-bar')).toBeTruthy();
        expect(within(rows[0]).getByText('3 hours ago').tagName).toBe('STRONG');
    });

    it('does not render placeholders for null optional fields', () => {
        const view = render(
            <RankedList
                ariaLabel="Sparse entries"
                items={[{
                    key: 'only',
                    primary: 'Only primary',
                    secondary: null,
                    extra: null,
                    value: null,
                }]}
            />,
        );
        const row = view.getByRole('listitem');

        expect(within(row).getByText('Only primary')).toBeTruthy();
        expect(row.querySelector('[class*="secondary"]')).toBeNull();
        expect(row.querySelector('[class*="extra"]')).toBeNull();
        expect(row.querySelector('strong')).toBeNull();
    });

    it('shows a busy loading state instead of the list', () => {
        const view = render(
            <RankedList
                ariaLabel="Loading entries"
                items={[{ key: 'hidden', primary: 'Hidden' }]}
                loading
            />,
        );
        const loading = view.getByText('Loading');

        expect(loading.getAttribute('aria-busy')).toBe('true');
        expect(view.queryByRole('list')).toBeNull();
        expect(view.queryByText('Hidden')).toBeNull();
    });

    it('shows the configured empty state', () => {
        const view = render(
            <RankedList
                ariaLabel="Empty entries"
                items={[]}
                emptyText="No ranked entries"
            />,
        );

        expect(view.getByText('No ranked entries').tagName).toBe('P');
        expect(view.queryByRole('list')).toBeNull();
    });

    it('uses the default empty state', () => {
        const view = render(<RankedList ariaLabel="Empty entries" items={[]} />);

        expect(view.getByText('Nothing yet.')).toBeTruthy();
    });
});
