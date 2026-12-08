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

import { DispenserNetworkCards } from '../../../src/pages/dispensers/DispenserNetworkCards.jsx';
import { statusGroups } from '../../../src/pages/dispensers/dispenserSummary.js';
import fixture from '../../fixtures/dispenserSummary.json';

const COINS = ['TBTC', 'TLTC', 'TDOGE'];
const chains = COINS.map((coin) => ({ coin, summary: fixture[coin], error: null }));

afterEach(cleanup);

describe('DispenserNetworkCards', () => {
    it('renders one card per chain with Dogecoin stats and status legend', () => {
        const view = render(<DispenserNetworkCards chains={chains} />);
        const cards = view.container.querySelectorAll('section');
        const bitcoinCard = view.getByText('Bitcoin').closest('section');
        const dogecoinCard = view.getByText('Dogecoin').closest('section');
        const stats = within(dogecoinCard).getByRole('group', { name: 'Dogecoin summary' });
        const legend = within(dogecoinCard).getByRole('list', {
            name: 'Dogecoin dispenser status legend',
        });

        expect(cards).toHaveLength(3);
        expect([...stats.querySelectorAll('dd')].map((node) => node.textContent)).toEqual([
            '26', '18', '64', '25',
        ]);
        expect(within(legend).getByText('Open')).toBeTruthy();
        expect(within(legend).getByText('18')).toBeTruthy();
        expect(within(bitcoinCard).queryByText('Open')).toBeNull();
    });

    it('shows never-dispensed and failed-chain messages', () => {
        const neverDispensed = {
            ...fixture.TBTC,
            dispenses: { ...fixture.TBTC.dispenses, last_time: null },
        };
        const view = render(
            <DispenserNetworkCards chains={[
                { coin: 'TBTC', summary: neverDispensed, error: null },
                { coin: 'TLTC', summary: null, error: new Error('offline') },
            ]} />,
        );

        expect(view.getByText('no dispenses yet')).toBeTruthy();
        expect(view.getByText("Could not load this chain's summary.")).toBeTruthy();
        const failedCard = view.getByText('Litecoin').closest('section');
        expect(within(failedCard).queryByRole('group', { name: 'Litecoin summary' })).toBeNull();
    });

    it('shows the counting state when dispenser status totals are not ready', () => {
        const counting = {
            ...fixture.TBTC,
            dispensers: { ...fixture.TBTC.dispensers, by_status: null },
            counting: ['dispense_week', 'dispenser'],
        };
        const view = render(
            <DispenserNetworkCards chains={[
                { coin: 'TBTC', summary: counting, error: null },
            ]} />,
        );
        const card = view.getByText('Bitcoin').closest('section');

        expect(statusGroups(counting.dispensers.by_status).every(({ count }) => count === 0))
            .toBe(true);
        expect(within(card).getByText('Still counting')).toBeTruthy();
        expect(within(card).queryByRole('group', { name: 'Bitcoin summary' })).toBeNull();
        expect(within(card).queryByText("Could not load this chain's summary.")).toBeNull();
    });

    it('shows every card when all card sections are still counting', () => {
        const countingChains = COINS.map((coin) => ({
            coin,
            summary: {
                ...fixture[coin],
                dispensers: null,
                dispenses: null,
                counting: ['dispense_week', 'dispenser'],
            },
            error: null,
        }));
        const view = render(<DispenserNetworkCards chains={countingChains} />);
        const cards = view.container.querySelectorAll('section');

        expect(cards).toHaveLength(3);
        cards.forEach((card) => {
            expect(within(card).getByRole('status', { name: 'Still counting' })).toBeTruthy();
            expect(card.textContent).toContain('Still counting');
            expect(within(card).queryByRole('group')).toBeNull();
            expect(within(card).queryByText("Could not load this chain's summary.")).toBeNull();
        });
    });

    it('renders a single card for a single-chain page', () => {
        const view = render(<DispenserNetworkCards chains={[chains[2]]} />);

        expect(view.container.querySelectorAll('section')).toHaveLength(1);
        expect(view.getByText('Dogecoin')).toBeTruthy();
    });
});
