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

import { DispenserRecords } from '../../../src/pages/dispensers/DispenserRecords.jsx';

const records = {
    biggest_stock: {
        coin: 'TDOGE', action_index: '12', give_tick: 'papeto',
        escrow_remaining: '99400.00000000', give_escrow: '100000',
    },
    cheapest_lot: {
        coin: 'TDOGE', action_index: '13', give_tick: 'BAC0N', give_amount: '1',
        get_coin: 'DOGE', get_amount: '0.00001500', fiat: false,
    },
    most_attempted: {
        coin: 'TBTC', action_index: '14', give_tick: 'DOGESWAP', tries: '24', valid: '1',
    },
    top_buyer: {
        coin: 'TLTC', address: 'nWrkkyExampleBuyer6qvg2W', valid_dispenses: '4',
    },
};

afterEach(cleanup);

describe('DispenserRecords', () => {
    it('renders all four records in order with their detail lines', () => {
        const view = render(<DispenserRecords records={records} />);

        expect(view.getByRole('heading', { level: 2, name: 'Notable records' })).toBeTruthy();
        expect(view.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent))
            .toEqual([
                'Biggest stock, all time',
                'Cheapest lot, all time',
                'Most attempted, all time',
                'Top buyer, all time',
            ]);
        expect(view.getByText('99,400 left of 100,000')).toBeTruthy();
        const lot = view.getByText(/for 0.000015 DOGE/);
        expect(lot.textContent).toBe('1 BAC0N for 0.000015 DOGE');
        expect(within(lot).getByRole('link').getAttribute('href')).toBe('/TDOGE/token/BAC0N');
        expect(view.getByText('24 tries, 1 valid')).toBeTruthy();
        expect(view.getByText('4 valid dispenses')).toBeTruthy();
    });

    it('links record ticks to dispensers and the shortened buyer to its address', () => {
        const view = render(<DispenserRecords records={records} />);

        expect(view.getByRole('link', { name: 'papeto' }).getAttribute('href'))
            .toBe('/TDOGE/dispenser/12');
        expect(view.getAllByRole('link', { name: 'BAC0N' })[0].getAttribute('href'))
            .toBe('/TDOGE/dispenser/13');
        expect(view.getByRole('link', { name: 'DOGESWAP' }).getAttribute('href'))
            .toBe('/TBTC/dispenser/14');
        expect(view.getByRole('link', { name: 'nWrkky…vg2W' }).getAttribute('href'))
            .toBe('/TLTC/address/nWrkkyExampleBuyer6qvg2W');
    });

    it('shows None yet inside every null record card', () => {
        const view = render(<DispenserRecords records={{
            biggest_stock: null,
            cheapest_lot: null,
            most_attempted: null,
            top_buyer: null,
        }} />);
        const cards = view.getAllByRole('heading', { level: 3 })
            .map((heading) => heading.closest('article'));

        expect(cards).toHaveLength(4);
        for (const card of cards) expect(within(card).getByText('None yet')).toBeTruthy();
    });
});
