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

import { RewardsLanding } from '../../../src/pages/rewards/RewardsLanding.jsx';
import { EXPLORER_ICONS } from '../../../src/style-guide/sections/IconsSection.jsx';
import { TOKEN_VALUES } from '../../../src/style-guide/sections/TokensSection.jsx';
import fixture from './rewardStats.fixture.json';

afterEach(cleanup);

describe('RewardsLanding', () => {
    it('catalogs its icons and chart color token in the style guide', () => {
        const icons = EXPLORER_ICONS.map(([name]) => name);
        const accentTokens = TOKEN_VALUES.filter(({ name }) => name === '--xc-accent-primary');

        expect(icons).toEqual(expect.arrayContaining([
            'CalendarCheck',
            'CalendarClock',
            'ChartColumn',
            'ChartPie',
        ]));
        expect(new Set(icons).size).toBe(icons.length);
        expect(accentTokens).toHaveLength(1);
        expect(accentTokens[0]).toEqual({
            name: '--xc-accent-primary',
            light: '#1A7BAC',
            dark: '#1A7BAC',
            paint: false,
        });
    });

    it('renders reward totals and all three chart sections', () => {
        const view = render(<RewardsLanding data={fixture} />);
        const totals = view.getByLabelText('Reward totals');

        expect(within(totals).getByText('last 24 h').nextElementSibling.textContent).toBe('1');
        expect(within(totals).getByText('last 7 days').nextElementSibling.textContent).toBe('21');
        expect(within(totals).getByText('all time').nextElementSibling.textContent).toBe('190');
        expect(view.getByText(
            'About 2 rewards on a typical day; the busiest day was Nov 25 with 8. '
            + 'Green bars are days with 6 or more.',
        )).toBeTruthy();
        expect(view.getByText('83 of 100')).toBeTruthy();
        expect(view.getByText('85%')).toBeTruthy();
    });

    it('renders each type in order with grouped reward and payment totals', () => {
        const view = render(<RewardsLanding data={fixture} />);
        const list = view.getByRole('list', { name: 'Reward types' });
        const rows = within(list).getAllByRole('listitem');

        expect(rows).toHaveLength(6);
        expect(rows.map((row) => row.querySelector('code').textContent)).toEqual([
            'anchor_bundle',
            'rollcall_publish',
            'anchor_archive',
            'anchor_LTC',
            'anchor_DOGE',
            'anchor_BTC',
        ]);
        expect(rows[0].textContent).toContain('162 / 1,620 paid');
        expect(view.getByText('The other 5 types share the remaining 28 rewards.')).toBeTruthy();
    });

    it.each([
        ['null data', { data: null }],
        ['an error', { data: fixture, error: new Error('unavailable') }],
        ['zero rewards', { data: { ...fixture, rewards: 0 } }],
    ])('renders nothing for %s', (_label, props) => {
        const view = render(<RewardsLanding {...props} />);

        expect(view.container.childElementCount).toBe(0);
    });
});
