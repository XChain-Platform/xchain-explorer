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
import { Flag, FlagOff, UserRound } from 'lucide-react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PollTimelineCard } from '../../../src/pages/governance/PollTimelineCard.jsx';
import { EXPLORER_ICONS } from '../../../src/style-guide/sections/IconsSection.jsx';
import fixture from './governanceStats.fixture.json';

const latest = fixture.latest;

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T12:00:00Z'));
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

function timelineRows() {
    return [...screen.getByRole('list', { name: 'Poll timeline' }).children];
}

function rowBody(row) {
    return row.children[1].firstElementChild.textContent;
}

describe('PollTimelineCard', () => {
    it('catalogs every timeline-specific icon', () => {
        expect(EXPLORER_ICONS.filter(([name]) => [
            'Flag',
            'FlagOff',
            'UserRound',
        ].includes(name))).toEqual([
            ['Flag', Flag],
            ['FlagOff', FlagOff],
            ['UserRound', UserRound],
        ]);
    });

    it('renders the latest poll events in story order', () => {
        render(<PollTimelineCard latest={latest} coin="TDOGE" />);

        expect(screen.getByRole('heading', {
            level: 3,
            name: 'How the latest poll played out',
        })).toBeTruthy();
        expect(screen.getByText('blocks 68,025,718 to 68,025,863')).toBeTruthy();

        const rows = timelineRows();
        expect(rows).toHaveLength(6);
        expect(rows.map(rowBody)).toEqual([
            'Poll opened by ndNNBS…RacsnH',
            'nYE1ct…5116d4 voted NO',
            'nW2GuR…GJUjgj delegated to nYE1ct…5116d4',
            'ndDEAA…XVGNhc voted NO',
            'nYE1ct…5116d4 voted YES replaced ballot',
            'Finalized: YES won 198 to 1',
        ]);
        expect(rows.map((row) => row.children[1].lastElementChild.textContent)).toEqual([
            'block 68,025,718',
            'block 68,025,724',
            'block 68,025,732',
            'block 68,025,735',
            'block 68,025,739',
            'block 68,025,863',
        ]);
        expect(rows.map((row) => row.lastElementChild.textContent))
            .toEqual(Array(6).fill('39 days ago'));
        expect(within(rows[4]).getByText('replaced ballot')).toBeTruthy();
    });

    it('links shortened addresses to the selected chain', () => {
        render(<PollTimelineCard latest={latest} coin="TDOGE" />);

        const links = screen.getAllByRole('link', { name: 'nYE1ct…5116d4' });
        expect(links[0].getAttribute('href'))
            .toBe('/TDOGE/address/nYE1cteYw35ztiQqRAHY9TcXMgH75116d4');
        expect(links[0].getAttribute('title'))
            .toBe('nYE1cteYw35ztiQqRAHY9TcXMgH75116d4');
    });

    it('shows the truncation note only when the timeline is truncated', () => {
        const view = render(<PollTimelineCard latest={latest} coin="TDOGE" />);
        const note = 'Showing the latest 10 ballots and delegations.';

        expect(screen.queryByText(note)).toBeNull();
        view.rerender(
            <PollTimelineCard
                latest={{ ...latest, timeline_truncated: true }}
                coin="TDOGE"
            />,
        );
        expect(screen.getByText(note)).toBeTruthy();
    });

    it('describes a cleared delegation', () => {
        const cleared = {
            ...latest.timeline[2],
            delegate: null,
        };
        render(
            <PollTimelineCard
                latest={{ ...latest, timeline: [cleared] }}
                coin="TDOGE"
            />,
        );

        expect(rowBody(timelineRows()[0]))
            .toBe('nW2GuR…GJUjgj cleared their delegation');
    });

    it('renders the chain-specific empty sentence without a window', () => {
        render(<PollTimelineCard latest={null} coin="TDOGE" />);

        expect(screen.getByText(
            'The timeline appears once a poll on Dogecoin closes.',
        )).toBeTruthy();
        expect(screen.queryByText(/^blocks /)).toBeNull();
        expect(screen.queryByRole('list', { name: 'Poll timeline' })).toBeNull();
    });
});
