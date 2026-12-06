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
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';

import { OrdersByChainCard } from '../../../src/pages/orders/OrdersByChainCard.jsx';
import styles from '../../../src/pages/orders/ordersByChainCard.module.css';

const stylesheet = readFileSync(
    'web/src/pages/orders/ordersByChainCard.module.css',
    'utf8',
);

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

afterEach(cleanup);

describe('OrdersByChainCard', () => {
    it('renders chain rows, totals, and links in source order', () => {
        const view = render(<OrdersByChainCard data={fixture} />);
        const rows = view.getAllByRole('listitem');

        expect(view.getByRole('heading', { level: 3, name: 'Orders by chain' })).toBeTruthy();
        expect(view.getByText('all time')).toBeTruthy();
        expect(rows.map((row) => within(row).getByRole('link').textContent)).toEqual([
            'Bitcoin', 'Litecoin', 'Dogecoin',
        ]);
        expect(rows.map((row) => within(row).getByRole('link').getAttribute('href'))).toEqual([
            '/TBTC/orders', '/TLTC/orders', '/TDOGE/orders',
        ]);
        expect(rows.map((row) => within(row).getByText(/^(11|2|31)$/).textContent)).toEqual([
            '11', '2', '31',
        ]);
    });

    it('makes the Dogecoin bar the widest', () => {
        const view = render(<OrdersByChainCard data={fixture} />);
        const widths = [...view.container.querySelectorAll('[class*="leaderFill"]')]
            .map((fill) => parseFloat(fill.style.width));

        expect(widths).toHaveLength(3);
        expect(widths[2]).toBe(100);
        expect(widths[2]).toBeGreaterThan(widths[0]);
        expect(widths[0]).toBeGreaterThan(widths[1]);
    });

    it('sizes each chain badge at 14px', () => {
        const view = render(<OrdersByChainCard data={fixture} />);
        const rows = view.getAllByRole('listitem');
        const badges = rows.map((row) => within(row).getByRole('img'));

        expect(badges).toHaveLength(3);
        badges.forEach((badge) => {
            expect(badge.parentElement?.classList.contains(styles.badge)).toBe(true);
        });
        expect(stylesheet).toMatch(
            /\.badge\s*\{[^}]*--xc-badge-icon-size-sm:\s*14px;/,
        );
    });

    it('renders the empty form', () => {
        const view = render(<OrdersByChainCard data={{ ...fixture, by_chain: [] }} />);

        expect(view.getByText('No chain answered.')).toBeTruthy();
        expect(view.queryByRole('list')).toBeNull();
    });

    it('renders Loading for null data', () => {
        const view = render(<OrdersByChainCard data={null} />);
        const loading = view.getByText('Loading');

        expect(loading.getAttribute('aria-busy')).toBe('true');
        expect(view.queryByRole('list')).toBeNull();
    });
});
