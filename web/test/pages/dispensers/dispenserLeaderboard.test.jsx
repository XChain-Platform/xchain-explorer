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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DispenserLeaderboard } from '../../../src/pages/dispensers/DispenserLeaderboard.jsx';
import { mergeSummaries } from '../../../src/pages/dispensers/dispenserSummary.js';
import fixture from '../../fixtures/dispenserSummary.json';

const leaderboard = mergeSummaries(Object.values(fixture).map((summary) => ({
    coin: summary.coin,
    summary,
}))).leaderboard;

function renderBoard() {
    return render(<DispenserLeaderboard leaderboard={leaderboard} />);
}

function selectedWindow(view) {
    return within(view.getByRole('group', { name: 'Leaderboard window' }))
        .getAllByRole('button')
        .find((button) => button.getAttribute('aria-pressed') === 'true');
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-12-05T00:00:00Z'));
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    localStorage.clear();
});

describe('DispenserLeaderboard', () => {
    it('opens Trending at its all-time fallback with the merged leader first', () => {
        const view = renderBoard();
        const panel = view.getByRole('tabpanel');
        const rows = within(panel).getAllByRole('row');

        expect(view.getByRole('heading', { level: 2, name: 'Leaderboard' })).toBeTruthy();
        expect(selectedWindow(view).textContent).toBe('All time');
        expect(within(panel).getByText(
            'Most valid dispenses. Window: All time, because the last 7 days are empty',
        )).toBeTruthy();
        const lot = within(rows[1]).getByText(/for 5 DOGE/);
        expect(lot.textContent).toBe('1 FAIRYWINK for 5 DOGE');
        expect(within(rows[1]).getAllByRole('link', { name: 'FAIRYWINK' })
            .map((link) => link.getAttribute('href')))
            .toEqual(['/TDOGE/dispenser/4301', '/TDOGE/token/FAIRYWINK']);
        expect(within(rows[1]).getByText('0 of 5')).toBeTruthy();
    });

    it('keeps a separate window for Trending and New while swapping rows', () => {
        const view = renderBoard();

        fireEvent.click(view.getByRole('button', { name: '24 h' }));
        expect(within(view.getByRole('tabpanel'))
            .getByText('No dispensers in this window')).toBeTruthy();

        fireEvent.click(view.getByRole('tab', { name: 'New' }));
        expect(selectedWindow(view).textContent).toBe('7 days');
        expect(within(view.getByRole('tabpanel')).getAllByRole('link', { name: 'BAC0N' }))
            .toHaveLength(2);

        fireEvent.click(view.getByRole('button', { name: 'All time' }));
        fireEvent.click(view.getByRole('tab', { name: 'Trending' }));
        expect(selectedWindow(view).textContent).toBe('24 h');
        expect(within(view.getByRole('tabpanel'))
            .getByText('No dispensers in this window')).toBeTruthy();
    });

    it('hides the window control on Expiring soon and restores it on New', () => {
        const view = renderBoard();

        fireEvent.click(view.getByRole('tab', { name: 'Expiring soon' }));
        expect(view.queryByRole('group', { name: 'Leaderboard window' })).toBeNull();
        expect(within(view.getByRole('tabpanel')).getByText(
            'Open dispensers closest to expiry',
        )).toBeTruthy();

        fireEvent.click(view.getByRole('tab', { name: 'New' }));
        expect(view.getByRole('group', { name: 'Leaderboard window' })).toBeTruthy();
        expect(selectedWindow(view).textContent).toBe('7 days');
    });

    it('links each dispenser to its own page', () => {
        const view = renderBoard();

        expect(within(view.getByRole('tabpanel')).getAllByRole('link', { name: 'FAIRYWINK' })[0]
            .getAttribute('href')).toBe('/TDOGE/dispenser/4301');

        fireEvent.click(view.getByRole('tab', { name: 'Nearly sold out' }));
        expect(within(view.getByRole('tabpanel')).getAllByRole('link', { name: 'D0R1T0S' })[0]
            .getAttribute('href')).toBe('/TDOGE/dispenser/4302');
    });

    it('marks only the non-phone columns as desktop-only on every board', () => {
        const view = renderBoard();
        const cases = [
            ['Trending', ['Lot', 'Tries', 'Stock left', 'Last dispense']],
            ['New', ['Lot', 'Stock left']],
            ['Expiring soon', ['Lot', 'Stock left']],
            ['Nearly sold out', ['Lot', 'Stock left']],
        ];

        for (const [tabName, desktopLabels] of cases) {
            fireEvent.click(view.getByRole('tab', { name: tabName }));
            const headers = within(view.getByRole('tabpanel')).getAllByRole('columnheader');
            const desktop = headers
                .filter((header) => header.querySelector('[class*="desktopOnly"]'))
                .map((header) => header.textContent);
            expect(desktop).toEqual(desktopLabels);
            expect(headers
                .filter((header) => !header.querySelector('[class*="desktopOnly"]'))
                .map((header) => header.textContent)).toEqual(
                tabName === 'Trending'
                    ? ['#', 'Dispenser', 'Valid', 'Status']
                    : tabName === 'New'
                        ? ['#', 'Dispenser', 'Created', 'Status']
                        : tabName === 'Expiring soon'
                            ? ['#', 'Dispenser', 'Expires', 'Status']
                            : ['#', 'Dispenser', 'Left', 'Status'],
            );
        }
    });

    it('opens the first tab that has rows', () => {
        const none = { '24h': [], '7d': [], all: [] };
        const empty = { trending: none, new: none, expiring_soon: [], nearly_sold_out: [] };
        const cases = [
            [{}, 'Trending'],
            [{ new: leaderboard.new }, 'New'],
            [{ expiring_soon: leaderboard.expiring_soon }, 'Expiring soon'],
            [{ nearly_sold_out: leaderboard.nearly_sold_out }, 'Nearly sold out'],
        ];

        for (const [rows, name] of cases) {
            const view = render(<DispenserLeaderboard leaderboard={{ ...empty, ...rows }} />);
            expect(view.getByRole('tab', { selected: true }).textContent).toBe(name);
            view.unmount();
        }
    });

    it('puts the window control in the panel and names the board only on its tab', () => {
        const panel = renderBoard().getByRole('tabpanel');

        expect(within(panel).getByRole('group', { name: 'Leaderboard window' })).toBeTruthy();
        expect(within(panel).queryByRole('heading')).toBeNull();
    });
});
