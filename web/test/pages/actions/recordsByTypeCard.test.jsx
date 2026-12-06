// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { RecordsByTypeCard } from '../../../src/pages/actions/RecordsByTypeCard.jsx';

const NOTE = 'Detail rows per type from network totals. One SEND action with many outputs adds '
    + 'many send records, so these do not sum to the action count.';

afterEach(cleanup);

describe('RecordsByTypeCard', () => {
    it('renders the card heading, window, records in order, and explanatory note', () => {
        render(<RecordsByTypeCard records={[
            { key: 'sends', label: 'Sends', count: 17190 },
            { key: 'prices', label: 'Prices', count: 4517 },
            { key: 'custom', label: 'Custom', count: 29 },
        ]} />);

        expect(screen.getByRole('heading', { level: 3, name: 'Records by type' })).toBeTruthy();
        expect(screen.getByText('all time')).toBeTruthy();

        const grid = screen.getByRole('list', { name: 'Record totals by type' });
        const cells = within(grid).getAllByRole('listitem');
        expect(cells).toHaveLength(3);
        expect(cells.map((cell) => cell.textContent)).toEqual([
            'Sends17,190',
            'Prices4,517',
            'Custom29',
        ]);
        expect(grid.nextElementSibling).toBe(screen.getByText(NOTE));
    });

    it('renders the unavailable state for null records', () => {
        render(<RecordsByTypeCard records={null} />);

        expect(screen.getByText('Unavailable right now')).toBeTruthy();
    });

    it('renders the empty state for an empty record list', () => {
        render(<RecordsByTypeCard records={[]} />);

        expect(screen.getByText('No records yet')).toBeTruthy();
    });
});
