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
import { resolve } from 'node:path';
import { cleanup, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { MatchesSettledCard } from '../../../src/pages/orders/MatchesSettledCard.jsx';

const source = readFileSync(resolve(
    process.cwd(),
    'web/src/pages/orders/MatchesSettledCard.jsx',
), 'utf8');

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

describe('MatchesSettledCard', () => {
    it('passes every settlement state its exact literal Explorer token', () => {
        const data = {
            ...fixture,
            matches: {
                total: 5,
                instant_settled: 1,
                coinpay_settled: 1,
                coinpay_waiting: 1,
                coinpay_expired: 1,
                other: 1,
            },
        };
        const view = render(<MatchesSettledCard data={data} />);
        const entries = within(
            view.getByRole('list', { name: 'How matches settled legend' }),
        ).getAllByRole('listitem');
        const segments = [...view.container.querySelectorAll('[data-segment]')];
        const colors = [
            'var(--xc-success)',
            'var(--xc-info)',
            'var(--xc-warning)',
            'var(--xc-danger-fg)',
            'var(--xc-text-muted)',
        ];
        const segmentSource = source.match(
            /const MATCH_SEGMENTS = \[(?<segments>[\s\S]*?)\n\];/u,
        )?.groups?.segments;

        expect(segments.map((segment) => segment.style.background)).toEqual(colors);
        expect(entries.map((entry) => entry.firstElementChild.style.background))
            .toEqual(colors);
        expect(segmentSource?.match(/var\(--xc-[a-z0-9-]+\)/gu)).toEqual(colors);
        expect(source).not.toMatch(/var\(--xc-\$\{/u);
    });

    it('renders the total and non-zero settlement outcomes in order', () => {
        const view = render(<MatchesSettledCard data={fixture} />);
        const legend = view.getByRole('list', { name: 'How matches settled legend' });
        const entries = within(legend).getAllByRole('listitem');
        const segments = [...view.container.querySelectorAll('[data-segment]')];

        expect(view.getByText('10')).toBeTruthy();
        expect(view.getByText('matches')).toBeTruthy();
        expect(segments.map((segment) => segment.style.background)).toEqual([
            'var(--xc-success)',
            'var(--xc-info)',
            'var(--xc-warning)',
        ]);
        expect(entries).toHaveLength(3);
        expect(entries.map((entry) => entry.textContent)).toEqual([
            'instant, settled4',
            'coinpay, settled1',
            'coinpay, waiting for payment5',
        ]);
    });

    it('adds an expired coinpay entry when its count is non-zero', () => {
        const data = {
            ...fixture,
            matches: { ...fixture.matches, total: 12, coinpay_expired: 2 },
        };
        const view = render(<MatchesSettledCard data={data} />);
        const legend = view.getByRole('list', { name: 'How matches settled legend' });
        const entries = within(legend).getAllByRole('listitem');

        expect(entries).toHaveLength(4);
        expect(entries[3].textContent).toBe('coinpay, expired unpaid2');
    });

    it('uses the singular match label', () => {
        const data = {
            ...fixture,
            matches: {
                ...fixture.matches,
                total: 1,
                instant_settled: 1,
                coinpay_settled: 0,
                coinpay_waiting: 0,
            },
        };
        const view = render(<MatchesSettledCard data={data} />);
        const label = view.getByText('match');

        expect(label.previousElementSibling.textContent).toBe('1');
    });

    it('renders the zero form without a settlement bar', () => {
        const data = {
            ...fixture,
            matches: {
                total: 0,
                instant_settled: 0,
                coinpay_settled: 0,
                coinpay_waiting: 0,
                coinpay_expired: 0,
                other: 0,
            },
        };
        const view = render(<MatchesSettledCard data={data} />);

        expect(view.getByText('0')).toBeTruthy();
        expect(view.getByText('matches')).toBeTruthy();
        expect(view.getByText('No order has matched yet.')).toBeTruthy();
        expect(view.queryByRole('img', { name: 'How matches settled' })).toBeNull();
    });

    it('renders a busy loading line for null data', () => {
        const view = render(<MatchesSettledCard data={null} />);
        const loading = view.getByText('Loading');

        expect(loading.getAttribute('aria-busy')).toBe('true');
        expect(view.queryByRole('img', { name: 'How matches settled' })).toBeNull();
    });
});
