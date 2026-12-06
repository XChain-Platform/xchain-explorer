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
import { afterEach, describe, expect, it } from 'vitest';

import { OrdersPerDayCard } from '../../../src/pages/orders/OrdersPerDayCard.jsx';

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
    weekly: [{
        t: 1788739200,
        label: 'Sep 7',
        counts: { TBTC: 4, TLTC: 0, TDOGE: 0 },
    }],
    daily: [
        { t: 1795392000, label: 'Nov 23', counts: { TBTC: 0, TLTC: 0, TDOGE: 0 } },
        { t: 1795478400, label: 'Nov 24', counts: { TBTC: 0, TLTC: 0, TDOGE: 0 } },
        { t: 1795564800, label: 'Nov 25', counts: { TBTC: 0, TLTC: 0, TDOGE: 0 } },
        { t: 1795651200, label: 'Nov 26', counts: { TBTC: 0, TLTC: 0, TDOGE: 0 } },
        { t: 1795737600, label: 'Nov 27', counts: { TBTC: 0, TLTC: 0, TDOGE: 0 } },
        { t: 1795824000, label: 'Nov 28', counts: { TBTC: 0, TLTC: 0, TDOGE: 0 } },
        { t: 1795910400, label: 'Nov 29', counts: { TBTC: 0, TLTC: 0, TDOGE: 0 } },
        { t: 1795996800, label: 'Nov 30', counts: { TBTC: 0, TLTC: 0, TDOGE: 0 } },
        { t: 1796083200, label: 'Dec 1', counts: { TBTC: 0, TLTC: 0, TDOGE: 0 } },
        { t: 1796169600, label: 'Dec 2', counts: { TBTC: 0, TLTC: 0, TDOGE: 0 } },
        { t: 1796256000, label: 'Dec 3', counts: { TBTC: 0, TLTC: 0, TDOGE: 0 } },
        { t: 1796342400, label: 'Dec 4', counts: { TBTC: 0, TLTC: 0, TDOGE: 0 } },
        { t: 1796428800, label: 'Dec 5', counts: { TBTC: 0, TLTC: 0, TDOGE: 0 } },
        { t: 1796515200, label: 'Dec 6', counts: { TBTC: 0, TLTC: 0, TDOGE: 0 } },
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

function cloneFixture() {
    return structuredClone(fixture);
}

afterEach(cleanup);

describe('OrdersPerDayCard', () => {
    it('renders all 14 daily bars when any day has orders', () => {
        const data = cloneFixture();
        data.daily[4].counts.TDOGE = 3;
        const view = render(<OrdersPerDayCard data={data} />);
        const chart = view.getByRole('img', { name: 'Orders per day, last 14 days' });

        expect(chart.querySelectorAll('[data-bar-key]')).toHaveLength(14);
        expect(chart.querySelector('[data-bar-key="1795737600"] [data-series-key="TDOGE"]'))
            .toBeTruthy();
        expect(view.getByRole('heading', { level: 3, name: 'Orders per day' })).toBeTruthy();
        expect(view.getByText('last 14 days')).toBeTruthy();
    });

    it('renders the exact empty copy for the merged shape', () => {
        const view = render(<OrdersPerDayCard data={fixture} />);

        expect(view.getByText('No orders in the last 14 days')).toBeTruthy();
        expect(view.getByText(
            'Newest order: Oct 19, 2026, 48 days ago. '
            + 'The all-time weekly chart above is the fallback.',
        )).toBeTruthy();
        expect(view.queryByRole('img', { name: 'Orders per day, last 14 days' })).toBeNull();
        expect(view.container.querySelector('[aria-hidden="true"][width="18"]')).toBeTruthy();
    });

    it('uses the singular one-day form', () => {
        const data = cloneFixture();
        data.last_time = data.now - 86400;

        const view = render(<OrdersPerDayCard data={data} />);

        expect(view.getByText(
            'Newest order: Oct 19, 2026, 1 day ago. '
            + 'The all-time weekly chart above is the fallback.',
        )).toBeTruthy();
    });

    it('uses today for an order from the current UTC day', () => {
        const data = cloneFixture();
        data.last_time = data.now - 3600;

        const view = render(<OrdersPerDayCard data={data} />);

        expect(view.getByText(
            'Newest order: Oct 19, 2026, today. '
            + 'The all-time weekly chart above is the fallback.',
        )).toBeTruthy();
    });

    it('renders the never-ordered form', () => {
        const data = cloneFixture();
        data.last_time = null;
        data.last_date = null;

        const view = render(<OrdersPerDayCard data={data} />);

        expect(view.getByText('No order has been placed yet.')).toBeTruthy();
        expect(view.queryByText(/Newest order:/u)).toBeNull();
    });

    it('omits the legend for one coin', () => {
        const data = cloneFixture();
        data.coins = ['TBTC'];
        data.daily = data.daily.map((day) => ({
            ...day,
            counts: { TBTC: day.t === 1795392000 ? 1 : 0 },
        }));

        const view = render(<OrdersPerDayCard data={data} />);

        expect(view.getByRole('img', { name: 'Orders per day, last 14 days' })).toBeTruthy();
        expect(view.queryByRole('list', { name: 'Chart legend' })).toBeNull();
    });

    it('renders the loading state for null data', () => {
        const view = render(<OrdersPerDayCard data={null} />);
        const loading = view.getByText('Loading');

        expect(loading.getAttribute('aria-busy')).toBe('true');
        expect(view.queryByText('No orders in the last 14 days')).toBeNull();
        expect(view.queryByRole('img', { name: 'Orders per day, last 14 days' })).toBeNull();
    });
});
