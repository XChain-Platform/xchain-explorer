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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    BiggestHolders,
    NewestAddresses,
} from '../../../src/pages/addresses/AddressLists.jsx';

const fixture = {
    coins: ['TBTC', 'TLTC', 'TDOGE'],
    failed: [],
    used_total: 97,
    registered_total: 1,
    first_action_time: 1756000000,
    active: { h24: 6, d7: 16, d30: 21, d90: 86 },
    chains: [],
    newest: [
        {
            rank: 1,
            coin: 'TBTC',
            address: 'mk39J5Pt7sQ2xT9uVbN4cR8dYvy1aUjJ4',
            first_action: 'XBRIDGE',
            first_block: 164390,
            first_time: 1764640000,
            actions: 2,
        },
        {
            rank: 2,
            coin: 'TDOGE',
            address: 'nYJwW2x8Qp3rT6uVbN4cR8dYDYJ9Ag6z',
            first_action: 'ORDER',
            first_block: 5200000,
            first_time: 1760840000,
            actions: 1,
        },
    ],
    holders: {
        coin: 'TBTC',
        tick: 'XCHAIN',
        status: 'ok',
        holder_count: 54,
        rows: [
            {
                rank: 1,
                address: 'mrewards4RQFYoZ5yEv4xr12PzfjDYViks',
                amount: '999868',
                percent: '32.74628194',
            },
            {
                rank: 2,
                address: 'tb1q7dz4lk3n8x2v6wq9m5r0c7h4s2a1d8f6vt60wyf',
                amount: '50000',
                percent: '1.63752380',
            },
        ],
    },
};

function cloneFixture() {
    return structuredClone(fixture);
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

describe('NewestAddresses', () => {
    it('renders ranked linked addresses with action details and relative times', () => {
        const view = render(<NewestAddresses data={fixture} />);
        const list = view.getByRole('list', { name: 'Newest addresses' });
        const rows = within(list).getAllByRole('listitem');
        const firstLink = within(rows[0]).getByRole('link', {
            name: 'mk39J5Pt…vy1aUjJ4',
        });

        expect(rows).toHaveLength(2);
        expect(within(rows[0]).getByText('1')).toBeTruthy();
        expect(within(rows[1]).getByText('2')).toBeTruthy();
        expect(firstLink.getAttribute('href')).toBe(
            '/TBTC/address/mk39J5Pt7sQ2xT9uVbN4cR8dYvy1aUjJ4',
        );
        expect(firstLink.getAttribute('title')).toBe('mk39J5Pt7sQ2xT9uVbN4cR8dYvy1aUjJ4');
        expect(within(rows[0]).getByText('XBRIDGE')).toBeTruthy();
        expect(within(rows[0]).getByText('2 actions so far')).toBeTruthy();
        expect(within(rows[1]).getByText('1 action so far')).toBeTruthy();
        expect(within(rows[0]).getByText('3 days ago')).toBeTruthy();
        expect(within(rows[1]).getByText('47 days ago')).toBeTruthy();
    });

    it('renders the empty and unavailable states', () => {
        const emptyData = cloneFixture();
        emptyData.newest = [];
        const view = render(<NewestAddresses data={emptyData} />);

        expect(view.getByText('No address has sent an action yet.')).toBeTruthy();
        view.rerender(<NewestAddresses data={{ ...emptyData, used_total: null }} />);
        expect(view.getByText('Newest addresses are not available right now.')).toBeTruthy();
    });
});

describe('BiggestHolders', () => {
    it('renders the token head, holder amounts, percentages, and one bar per row', () => {
        const view = render(<BiggestHolders data={fixture} />);
        const list = view.getByRole('list', { name: 'Biggest XCHAIN holders' });

        expect(view.getByText('XCHAIN').parentElement.tagName).toBe('STRONG');
        expect(view.getByText('XCHAIN').getAttribute('href')).toBe(`/${fixture.holders.coin}/token/XCHAIN`);
        expect(view.getByText('on Bitcoin, 54 holders')).toBeTruthy();
        expect(within(list).getByText('32.75 percent of supply')).toBeTruthy();
        expect(within(list).getByText('999,868')).toBeTruthy();
        expect(within(list).getAllByRole('img', { name: /percent of supply/ })).toHaveLength(2);
        expect(within(list).getByRole('img', { name: '32.75 percent of supply' })).toBeTruthy();
        expect(within(list).getByRole('img', { name: '1.64 percent of supply' })).toBeTruthy();
    });

    it('renders missing and failed holder states', () => {
        const missing = cloneFixture();
        missing.holders = {
            coin: 'TLTC',
            tick: 'XCHAIN',
            status: 'missing',
            holder_count: null,
            rows: [],
        };
        const view = render(<BiggestHolders data={missing} />);

        expect(view.getByText('XCHAIN is not issued on Litecoin yet.')).toBeTruthy();
        view.rerender(<BiggestHolders data={{
            ...missing,
            holders: { ...missing.holders, status: 'failed' },
        }} />);
        expect(view.getByText('Biggest holders are not available right now.')).toBeTruthy();
    });

    it('does not render a positive sub-hundredth holder share as zero', () => {
        const data = cloneFixture();
        data.holders.rows = [{
            ...data.holders.rows[0],
            percent: '0.000000000000228571',
        }];
        const view = render(<BiggestHolders data={data} />);

        expect(view.getByText('<0.01 percent of supply')).toBeTruthy();
    });
});

it('shows loading in both cards while data is null', () => {
    const view = render(
        <>
            <NewestAddresses data={null} />
            <BiggestHolders data={null} />
        </>,
    );
    const loading = view.getAllByText('Loading');

    expect(loading).toHaveLength(2);
    expect(loading.every((line) => line.getAttribute('aria-busy') === 'true')).toBe(true);
});
