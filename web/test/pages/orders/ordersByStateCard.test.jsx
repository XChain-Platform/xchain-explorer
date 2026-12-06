// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { cleanup, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { OrdersByStateCard } from '../../../src/pages/orders/OrdersByStateCard.jsx';
import styles from '../../../src/pages/orders/ordersByStateCard.module.css';

const STATE_TOKENS = [
    ['complete', '--xc-success'],
    ['open', '--xc-info'],
    ['expired', '--xc-text-muted'],
    ['cancelled', '--xc-warning'],
    ['invalid', '--xc-danger-fg'],
    ['cancelling', '--xc-outcome-4'],
    ['expiring', '--xc-outcome-2'],
    ['unknown', '--xc-outcome-unknown'],
];

const CSS_SOURCE = readFileSync(
    'web/src/pages/orders/ordersByStateCard.module.css',
    'utf8',
);

const FIXTURE = {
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
    daily: [{
        t: 1795392000,
        label: 'Nov 23',
        counts: { TBTC: 0, TLTC: 0, TDOGE: 0 },
    }],
    matches: {
        total: 10,
        instant_settled: 4,
        coinpay_settled: 1,
        coinpay_waiting: 5,
        coinpay_expired: 0,
        other: 0,
    },
};

function fixture(overrides = {}) {
    return {
        ...FIXTURE,
        ...overrides,
        by_state: { ...FIXTURE.by_state, ...overrides.by_state },
    };
}

afterEach(cleanup);

describe('OrdersByStateCard', () => {
    it('binds every rendered state class to its required literal colour token', () => {
        const byState = Object.fromEntries(STATE_TOKENS.map(([state]) => [state, 1]));
        const view = render(<OrdersByStateCard data={fixture({ total: 8, by_state: byState })} />);
        const chart = view.getByRole('img', { name: 'Orders by state' });
        const stateElements = [...chart.querySelectorAll('circle[data-segment]')];
        const legend = view.getByRole('list', { name: 'Orders by state legend' });
        const card = view.getByRole('heading', { name: 'Orders by state' }).closest('section');

        expect(stateElements.map((element) => element.dataset.segment)).toEqual(
            STATE_TOKENS.map(([state]) => state),
        );
        STATE_TOKENS.forEach(([state, token]) => {
            const stateLabel = within(legend).getByText(state);
            expect(stateLabel.classList.contains(styles[state])).toBe(true);
            expect(card.classList.contains(styles[state])).toBe(false);

            const classBlock = CSS_SOURCE.match(new RegExp(`\\.${state} \\{([^}]*)\\}`))?.[1];
            expect(classBlock).toContain(`color: var(${token});`);
        });
    });

    it('renders the total and the five non-zero states in the specified order and colours', () => {
        const view = render(<OrdersByStateCard data={fixture()} />);
        const chart = view.getByRole('img', { name: 'Orders by state' });
        const arcs = [...chart.querySelectorAll('circle[data-segment]')];
        const legend = view.getByRole('list', { name: 'Orders by state legend' });
        const items = within(legend).getAllByRole('listitem');

        expect(chart.textContent).toContain('44');
        expect(chart.textContent).toContain('orders');
        expect(arcs.map((arc) => arc.dataset.segment)).toEqual([
            'complete', 'open', 'expired', 'cancelled', 'invalid',
        ]);
        expect(arcs.map((arc) => arc.getAttribute('stroke'))).toEqual([
            'var(--xc-success)',
            'var(--xc-info)',
            'var(--xc-text-muted)',
            'var(--xc-warning)',
            'var(--xc-danger-fg)',
        ]);
        expect(items.map((item) => item.textContent)).toEqual([
            'complete13', 'open2', 'expired11', 'cancelled6', 'invalid12',
        ]);
    });

    it('adds a cancelling segment and uses the singular center label', () => {
        const data = fixture({
            total: 1,
            by_state: {
                complete: 0,
                open: 0,
                expired: 0,
                cancelled: 0,
                invalid: 0,
                cancelling: 1,
            },
        });
        const view = render(<OrdersByStateCard data={data} />);
        const chart = view.getByRole('img', { name: 'Orders by state' });
        const arc = chart.querySelector('circle[data-segment]');

        expect(arc.dataset.segment).toBe('cancelling');
        expect(arc.getAttribute('stroke')).toBe('var(--xc-outcome-4)');
        expect(chart.textContent).toContain('order');
        expect(chart.textContent).not.toContain('orders');
    });

    it('renders invalid reasons and the other-reasons row with formatted counts', () => {
        const view = render(<OrdersByStateCard data={fixture({ invalid_other: 1234 })} />);
        const section = view.getByRole('heading', {
            level: 4,
            name: 'Why orders were invalid',
        }).closest('section');
        const rows = within(section).getAllByRole('listitem');

        expect(rows.map((row) => row.textContent)).toEqual([
            'unsupported coin network10',
            'insufficient funds2',
            'other reasons1,234',
        ]);
    });

    it('omits the reasons section when invalid is zero', () => {
        const view = render(<OrdersByStateCard data={fixture({
            by_state: { invalid: 0, complete: 25 },
        })} />);

        expect(view.queryByText('Why orders were invalid')).toBeNull();
        expect(view.queryByText('unsupported coin network')).toBeNull();
    });

    it('shows the empty state without a donut', () => {
        const view = render(<OrdersByStateCard data={fixture({ total: 0 })} />);

        expect(view.getByText('No orders yet.')).toBeTruthy();
        expect(view.queryByRole('img', { name: 'Orders by state' })).toBeNull();
    });

    it('shows a busy loading line for null data', () => {
        const view = render(<OrdersByStateCard data={null} />);
        const loading = view.getByText('Loading');

        expect(loading.getAttribute('aria-busy')).toBe('true');
        expect(view.queryByRole('img', { name: 'Orders by state' })).toBeNull();
    });
});
