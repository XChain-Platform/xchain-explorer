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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LatestResultCard } from '../../../src/pages/governance/LatestResultCard.jsx';
import { EXPLORER_ICONS } from '../../../src/style-guide/sections/IconsSection.jsx';
import { TOKEN_VALUES } from '../../../src/style-guide/sections/TokensSection.jsx';
import fixture from './governanceStats.fixture.json';

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T12:00:00Z'));
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    localStorage.clear();
});

describe('LatestResultCard', () => {
    it('catalogs the accent token used by the winner tag', () => {
        expect(TOKEN_VALUES.find(({ name }) => name === '--xc-accent-primary')).toEqual({
            name: '--xc-accent-primary',
            light: '#1A7BAC',
            dark: '#1A7BAC',
            paint: false,
        });
    });

    it('catalogs the winner check icon', () => {
        expect(EXPLORER_ICONS.map(([name]) => name)).toContain('Check');
    });

    it('renders the finalized result in the mockup order', () => {
        const view = render(<LatestResultCard latest={fixture.latest} coin={fixture.coin} />);

        expect(view.getByRole('heading', { level: 3, name: 'Latest result' })).toBeTruthy();
        expect(view.getByText('opened 39 days ago')).toBeTruthy();
        expect(view.getByRole('link', { name: 'MGRTEST' }).getAttribute('href'))
            .toBe('/TDOGE/token/MGRTEST');
        expect(view.getByText('finalized')).toBeTruthy();
        expect(view.getByText('YES won')).toBeTruthy();
        expect(view.getByText('QA: delegation and ballot replacement test')).toBeTruthy();

        const meters = view.getAllByRole('meter');
        expect(meters.map((meter) => meter.getAttribute('aria-label'))).toEqual(['YES', 'NO']);
        expect(meters.map((meter) => Number(meter.getAttribute('aria-valuenow'))))
            .toEqual([99.5, 0.5]);
        expect(view.getByText('198')).toBeTruthy();
        expect(view.getAllByText(/1 voter/)).toHaveLength(2);

        expect([...view.container.querySelectorAll('dt')].map((term) => term.textContent)).toEqual([
            'Total weight',
            'Voters',
            'Quorum',
            'Delegations on this token',
            'Closed at block',
        ]);
        expect([...view.container.querySelectorAll('dd')].map((value) => value.textContent)).toEqual([
            '199',
            '2 (minimum 2, met)',
            '0.1, met',
            '1',
            '68,025,863',
        ]);
        expect(view.getByText(
            'Weight follows token balance. One vote delegation on this token points to the YES voter.',
        )).toBeTruthy();
    });

    it('renders the failed-quorum status without a winner', () => {
        const failed = {
            ...fixture.latest,
            poll_status: 'failed',
            winning_option: null,
            fail_reason: 'quorum',
        };
        const view = render(<LatestResultCard latest={failed} coin={fixture.coin} />);

        expect(view.getByText('failed quorum')).toBeTruthy();
        expect(view.queryByText('YES won')).toBeNull();
    });

    it('renders the chain-specific empty state without a window', () => {
        const view = render(<LatestResultCard latest={null} coin={fixture.coin} />);

        expect(view.getByText('No poll has closed on Dogecoin yet.')).toBeTruthy();
        expect(view.queryByText(/opened /)).toBeNull();
    });
});
