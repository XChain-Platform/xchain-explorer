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

import { OrdersPerWeekCard } from '../../../src/pages/orders/OrdersPerWeekCard.jsx';
import { chainDescriptor } from '../../../src/shell/SearchResults.jsx';

const fixture = {
    coins: ['TBTC', 'TLTC', 'TDOGE'],
    now: 1796558400,
    failed: [],
    total: 44,
    by_chain: [
        { coin: 'TBTC', total: 11 },
        { coin: 'TLTC', total: 2 },
        { coin: 'TDOGE', total: 31 },
    ],
    by_state: {
        open: 2,
        cancelling: 0,
        expiring: 0,
        complete: 13,
        expired: 11,
        cancelled: 6,
        invalid: 12,
        unknown: 0,
    },
    invalid_reasons: [
        { label: 'unsupported coin network', count: 10 },
        { label: 'insufficient funds', count: 2 },
    ],
    invalid_other: 0,
    first_time: 1788861600,
    last_time: 1792384380,
    last_date: 'Oct 19, 2026',
    weeks_from: 1788739200,
    weekly: [
        { t: 1788739200, label: 'Sep 7', counts: { TBTC: 4, TLTC: 1, TDOGE: 2 } },
        { t: 1789344000, label: 'Sep 14', counts: { TBTC: 2, TLTC: 0, TDOGE: 5 } },
        { t: 1789948800, label: 'Sep 21', counts: { TBTC: 1, TLTC: 0, TDOGE: 0 } },
        { t: 1790553600, label: 'Sep 28', counts: { TBTC: 0, TLTC: 0, TDOGE: 0 } },
        { t: 1791158400, label: 'Oct 5', counts: { TBTC: 4, TLTC: 2, TDOGE: 3 } },
        { t: 1791763200, label: 'Oct 12', counts: { TBTC: 5, TLTC: 2, TDOGE: 8 } },
        { t: 1792368000, label: 'Oct 19', counts: { TBTC: 0, TLTC: 0, TDOGE: 8 } },
        { t: 1792972800, label: 'Oct 26', counts: { TBTC: 1, TLTC: 0, TDOGE: 0 } },
        { t: 1793577600, label: 'Nov 2', counts: { TBTC: 0, TLTC: 0, TDOGE: 0 } },
        { t: 1794182400, label: 'Nov 9', counts: { TBTC: 0, TLTC: 1, TDOGE: 0 } },
        { t: 1794787200, label: 'Nov 16', counts: { TBTC: 0, TLTC: 0, TDOGE: 1 } },
        { t: 1795392000, label: 'Nov 23', counts: { TBTC: 1, TLTC: 0, TDOGE: 0 } },
        { t: 1795996800, label: 'Nov 30', counts: { TBTC: 0, TLTC: 1, TDOGE: 0 } },
    ],
    daily: [
        { t: 1795392000, label: 'Nov 23', counts: { TBTC: 0, TLTC: 0, TDOGE: 0 } },
    ],
    matches: {
        total: 10,
        instant_settled: 4,
        coinpay_settled: 1,
        coinpay_waiting: 5,
        coinpay_expired: 0,
        other: 0,
    },
};

afterEach(cleanup);

describe('OrdersPerWeekCard', () => {
    it('shows the title, all-time window, every week, and ordered chain series', () => {
        const view = render(<OrdersPerWeekCard data={fixture} />);
        const chart = view.getByRole('img', { name: 'Orders per week by chain' });
        const legend = view.getByRole('list', { name: 'Chart legend' });

        expect(view.getByRole('heading', { name: 'Orders per week' })).toBeTruthy();
        expect(view.getByText('all time, by week')).toBeTruthy();
        expect(chart.querySelectorAll('[data-bar-key]')).toHaveLength(13);
        expect(chart.querySelector(`[data-bar-key="${fixture.weekly[3].t}"] rect`)).toBeNull();
        expect(chart.querySelector(`[data-bar-key="${fixture.weekly[8].t}"] rect`)).toBeNull();
        expect(within(legend).getAllByRole('listitem').map((item) => item.textContent))
            .toEqual(['Bitcoin', 'Litecoin', 'Dogecoin']);

        const firstBar = chart.querySelector(`[data-bar-key="${fixture.weekly[0].t}"]`);
        expect([...firstBar.querySelectorAll('rect')].map((segment) => segment.getAttribute('fill')))
            .toEqual(fixture.coins.map((coin) => chainDescriptor(coin).color));
    });

    it('shows the capped window when the first order predates the weekly range', () => {
        const data = { ...fixture, first_time: fixture.weeks_from - 1 };
        const view = render(<OrdersPerWeekCard data={data} />);

        expect(view.getByText('last 104 weeks, by week')).toBeTruthy();
    });

    it('uses all time when no first order is recorded', () => {
        const view = render(<OrdersPerWeekCard data={{ ...fixture, first_time: null }} />);

        expect(view.getByText('all time, by week')).toBeTruthy();
    });

    it('uses the multi-chain quiet-period note', () => {
        const view = render(<OrdersPerWeekCard data={fixture} />);

        expect(view.getByText(
            'Weeks start Monday. The last 48 days had no new order on any chain.',
        )).toBeTruthy();
    });

    it('hides the legend and uses the single-chain aria label and note', () => {
        const data = {
            ...fixture,
            coins: ['TBTC'],
            weekly: fixture.weekly.map((week) => ({
                ...week,
                counts: { TBTC: week.counts.TBTC },
            })),
        };
        const view = render(<OrdersPerWeekCard data={data} />);

        expect(view.getByRole('img', { name: 'Orders per week' })).toBeTruthy();
        expect(view.queryByRole('list', { name: 'Chart legend' })).toBeNull();
        expect(view.getByText(
            'Weeks start Monday. The last 48 days had no new order on this chain.',
        )).toBeTruthy();
    });

    it('omits the quiet-period sentence when the newest order is under seven days old', () => {
        const data = { ...fixture, last_time: fixture.now - 6 * 86400 };
        const view = render(<OrdersPerWeekCard data={data} />);

        expect(view.getByText('Weeks start Monday.')).toBeTruthy();
        expect(view.queryByText(/had no new order/)).toBeNull();
    });

    it('shows a busy Loading line for null data', () => {
        const view = render(<OrdersPerWeekCard data={null} />);
        const loading = view.getByText('Loading');

        expect(loading.getAttribute('aria-busy')).toBe('true');
        expect(view.queryByRole('img')).toBeNull();
    });
});
