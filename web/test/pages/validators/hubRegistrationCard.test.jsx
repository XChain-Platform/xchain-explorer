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

import { HubRegistrationCard } from '../../../src/pages/validators/HubRegistrationCard.jsx';

const summary = {
    valid: { rows: 18 },
    hub_status: {
        rows: { active: 11, peered: 2, unregistered: 5, other: 0 },
        active_rows: { active: 10, peered: 0, unregistered: 2, other: 0 },
    },
};

afterEach(cleanup);

describe('HubRegistrationCard', () => {
    it('shows valid stake rows by hub registration', () => {
        const view = render(<HubRegistrationCard summary={summary} />);
        const chart = view.getByRole('img', { name: 'Valid stake rows by hub registration' });
        const legend = view.getByRole('list', {
            name: 'Valid stake rows by hub registration legend',
        });

        expect(view.getByRole('heading', { name: 'Hub registration' })).toBeTruthy();
        expect(view.getByText('now')).toBeTruthy();
        expect(within(chart).getByText('11/18')).toBeTruthy();
        expect(within(chart).getByText('hub active')).toBeTruthy();
        expect(within(legend).getByText('active')).toBeTruthy();
        expect(within(legend).getByText('11')).toBeTruthy();
        expect(within(legend).getByText('peered')).toBeTruthy();
        expect(within(legend).getByText('2')).toBeTruthy();
        expect(within(legend).getByText('unregistered')).toBeTruthy();
        expect(within(legend).getByText('5')).toBeTruthy();
        expect(within(legend).queryByText('other')).toBeNull();
        expect(view.getByText(
            'Read from the hub registry merged into each validator row.',
        )).toBeTruthy();
    });

    it('shows the unavailable state without a chart or registry note', () => {
        const view = render(<HubRegistrationCard summary={{ ...summary, hub_status: null }} />);

        expect(view.getByText(
            'The hub registry cannot be reached right now, so registration is unknown.',
        )).toBeTruthy();
        expect(view.queryByRole('img')).toBeNull();
        expect(view.queryByText(
            'Read from the hub registry merged into each validator row.',
        )).toBeNull();
    });

    it('shows the empty state before hub registration details', () => {
        const view = render(
            <HubRegistrationCard summary={{ ...summary, valid: { rows: 0 } }} />,
        );

        expect(view.getByText('No validators have staked on this chain yet.')).toBeTruthy();
        expect(view.queryByRole('img')).toBeNull();
        expect(view.queryByText(
            'Read from the hub registry merged into each validator row.',
        )).toBeNull();
    });
});
