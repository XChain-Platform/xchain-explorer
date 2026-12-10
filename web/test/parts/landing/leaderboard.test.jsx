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

import {
    Leaderboard,
    leaderBarPercent,
} from '../../../src/parts/landing/Leaderboard.jsx';

function TestIcon(props) {
    return <svg {...props} />;
}

const columns = [
    {
        key: 'name',
        label: 'Name',
        width: '60%',
        subline: (row) => row.chain,
        render: (row) => row.name,
    },
    {
        key: 'chain',
        label: 'Chain',
        width: '20%',
        desktopOnly: true,
        render: (row) => row.chain,
    },
    {
        key: 'score',
        label: 'Score',
        width: '20%',
        numeric: true,
        render: (row) => row.score,
    },
];

function makeTab(id, label, rows) {
    return {
        id,
        label,
        icon: TestIcon,
        title: `${label} board`,
        definition: `${label} definition`,
        columns,
        rows,
        preview: {
            primary: (row) => row.name,
            secondary: (row) => row.chain,
            value: (row) => row.score,
        },
    };
}

const tabs = [
    makeTab('new', 'New', [
        { id: 'n1', name: 'Alpha', chain: 'Bitcoin', score: 12 },
        { id: 'n2', name: 'Bravo', chain: 'Dogecoin', score: 9 },
    ]),
    makeTab('trending', 'Trending', [
        { id: 't1', name: 'Charlie', chain: 'Litecoin', score: 21 },
    ]),
    makeTab('held', 'Most held', [
        { id: 'h1', name: 'Delta', chain: 'Bitcoin', score: 34 },
    ]),
];

const originalScrollIntoView = Element.prototype.scrollIntoView;

function renderBoard(props = {}) {
    return render(
        <Leaderboard
            label="Token leaderboards"
            tabs={tabs}
            rowKey={(row) => row.id}
            emptyText="Nothing ranked"
            {...props}
        />,
    );
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    if (originalScrollIntoView) {
        Element.prototype.scrollIntoView = originalScrollIntoView;
    } else {
        delete Element.prototype.scrollIntoView;
    }
});

describe('Leaderboard', () => {
    it('renders the initial board title, definition, and rows', () => {
        const view = renderBoard();
        const panel = view.getByRole('tabpanel');

        expect(view.getByRole('tablist', { name: 'Token leaderboards' })).toBeTruthy();
        expect(within(panel).getByRole('heading', { name: 'New board' })).toBeTruthy();
        expect(within(panel).getByText('New definition')).toBeTruthy();
        expect(within(panel).getByText('Alpha')).toBeTruthy();
        expect(within(panel).getByText('Bravo')).toBeTruthy();
    });

    it('switches the board when another tab is clicked', () => {
        const view = renderBoard();

        fireEvent.click(view.getByRole('tab', { name: 'Trending' }));

        const panel = view.getByRole('tabpanel');
        expect(within(panel).getByRole('heading', { name: 'Trending board' })).toBeTruthy();
        expect(within(panel).getByText('Trending definition')).toBeTruthy();
        expect(within(panel).getByText('Charlie')).toBeTruthy();
    });

    it('previews every other preview board and never the active one', () => {
        const view = renderBoard({ initialTab: 'trending' });
        const previewHeadings = view.getAllByRole('heading', { level: 3 });

        expect(previewHeadings.map((heading) => heading.textContent)).toEqual([
            'New',
            'Most held',
        ]);
        expect(previewHeadings.some((heading) => heading.textContent === 'Trending')).toBe(false);
    });

    it('opens a preview board and scrolls the board card to the top', () => {
        const scrollIntoView = vi.fn();
        Object.defineProperty(Element.prototype, 'scrollIntoView', {
            configurable: true,
            value: scrollIntoView,
        });
        const view = renderBoard();
        const trendingCard = view.getByRole('heading', { level: 3, name: 'Trending' })
            .closest('section');

        fireEvent.click(within(trendingCard).getByRole('button', { name: 'Open board' }));

        expect(view.getByRole('heading', { level: 2, name: 'Trending board' })).toBeTruthy();
        expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    });

    it('reports a controlled change without switching itself', () => {
        const onTabChange = vi.fn();
        const view = renderBoard({ activeTab: 'new', onTabChange });

        fireEvent.click(view.getByRole('tab', { name: 'Trending' }));

        expect(onTabChange).toHaveBeenCalledWith('trending');
        expect(view.getByRole('heading', { level: 2, name: 'New board' })).toBeTruthy();
        expect(view.queryByRole('heading', { level: 2, name: 'Trending board' })).toBeNull();
    });

    it('shows Loading for null rows and emptyText for empty rows', () => {
        const stateTabs = [
            makeTab('loading', 'Loading board', null),
            makeTab('empty', 'Empty board', []),
        ];
        const view = render(
            <Leaderboard
                label="States"
                tabs={stateTabs}
                emptyText="Nothing ranked"
            />,
        );

        expect(within(view.getByRole('tabpanel')).getByText('Loading')
            .getAttribute('aria-busy')).toBe('true');
        expect(view.getByText('Nothing ranked')).toBeTruthy();

        fireEvent.click(view.getByRole('tab', { name: 'Empty board' }));

        expect(within(view.getByRole('tabpanel')).getByText('Nothing ranked')).toBeTruthy();
        expect(view.getByText('Loading').getAttribute('aria-busy')).toBe('true');
    });

    it('marks desktop-only table headings and cells with the hiding class', () => {
        const view = renderBoard();
        const panel = view.getByRole('tabpanel');

        expect(within(panel).getByRole('columnheader', { name: 'Chain' })
            .querySelector('[class*="desktopOnly"]')).toBeTruthy();
        within(panel).getAllByRole('cell', { name: /^(Bitcoin|Dogecoin)$/ })
            .forEach((cell) => {
                expect(cell.querySelector('[class*="desktopOnly"]')).toBeTruthy();
            });
    });

    it('moves selection with left and right arrow keys', () => {
        const view = renderBoard();

        fireEvent.keyDown(view.getByRole('tab', { name: 'New' }), { key: 'ArrowRight' });
        expect(view.getByRole('tab', { name: 'Trending' }).getAttribute('aria-selected'))
            .toBe('true');

        fireEvent.keyDown(view.getByRole('tab', { name: 'Trending' }), { key: 'ArrowLeft' });
        expect(view.getByRole('tab', { name: 'New' }).getAttribute('aria-selected')).toBe('true');
    });
});

describe('leaderBarPercent', () => {
    it('calculates linear, logarithmic, zero, and capped widths', () => {
        expect(leaderBarPercent(25, 100, 'linear')).toBe(25);
        expect(leaderBarPercent(10, 100, 'log')).toBeCloseTo(
            Math.log10(11) / Math.log10(101) * 100,
        );
        expect(leaderBarPercent(0, 100, 'linear')).toBe(0);
        expect(leaderBarPercent(150, 100, 'linear')).toBe(100);
    });
});
