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

import { EventTimeline } from '../../../src/parts/landing/EventTimeline.jsx';

function TestIcon(props) {
    return <svg data-testid="event-icon" {...props} />;
}

afterEach(cleanup);

describe('EventTimeline', () => {
    it('renders labeled events in order with their optional content', () => {
        const view = render(
            <EventTimeline
                ariaLabel="Poll events"
                items={[
                    {
                        key: 'opened',
                        icon: TestIcon,
                        body: <span>Poll opened</span>,
                        sub: <span>block 100</span>,
                        aside: <time>2 hours ago</time>,
                    },
                    {
                        key: 'closed',
                        icon: TestIcon,
                        body: <span>Poll finalized</span>,
                        sub: <span>block 120</span>,
                        aside: <time>now</time>,
                    },
                ]}
            />,
        );
        const list = view.getByRole('list', { name: 'Poll events' });
        const entries = within(list).getAllByRole('listitem');

        expect(entries).toHaveLength(2);
        expect(entries.map((entry) => entry.textContent)).toEqual([
            'Poll openedblock 1002 hours ago',
            'Poll finalizedblock 120now',
        ]);
        expect(within(entries[0]).getByText('Poll opened')).toBeTruthy();
        expect(within(entries[0]).getByText('block 100')).toBeTruthy();
        expect(within(entries[0]).getByText('2 hours ago')).toBeTruthy();
        expect(within(entries[1]).getByText('Poll finalized')).toBeTruthy();
        expect(within(entries[1]).getByText('block 120')).toBeTruthy();
        expect(within(entries[1]).getByText('now')).toBeTruthy();
        expect(view.getAllByTestId('event-icon').every((icon) => (
            icon.getAttribute('aria-hidden') === 'true' && icon.getAttribute('size') === '14'
        ))).toBe(true);
    });

    it('omits sub and aside nodes when they are null', () => {
        const view = render(
            <EventTimeline
                ariaLabel="Minimal events"
                items={[{ key: 'only', icon: TestIcon, body: 'Body only' }]}
            />,
        );
        const entry = view.getByRole('listitem');

        expect(entry.textContent).toBe('Body only');
        expect(entry.children).toHaveLength(2);
        expect(entry.children[1].children).toHaveLength(1);
    });

    it('renders nothing for an empty item list', () => {
        const view = render(<EventTimeline ariaLabel="No events" items={[]} />);

        expect(view.container.childElementCount).toBe(0);
        expect(view.queryByRole('list', { name: 'No events' })).toBeNull();
    });
});
