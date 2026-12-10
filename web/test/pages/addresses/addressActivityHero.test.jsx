// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { AddressActivityHero } from '../../../src/pages/addresses/AddressActivityHero.jsx';

const fixture = {
    coins: ['TBTC', 'TLTC', 'TDOGE'],
    failed: [],
    used_total: 97,
    registered_total: 1,
    first_action_time: 1756000000,
    active: { h24: 6, d7: 16, d30: 21, d90: 86 },
    chains: [
        {
            coin: 'TBTC',
            failed: false,
            used_total: 63,
            active: { h24: 2, d7: 5, d30: 9, d90: 40 },
            last_action_time: 1764890000,
        },
        {
            coin: 'TLTC',
            failed: false,
            used_total: 6,
            active: { h24: 0, d7: 0, d30: 0, d90: 4 },
            last_action_time: 1761616800,
        },
        {
            coin: 'TDOGE',
            failed: false,
            used_total: 28,
            active: { h24: 4, d7: 11, d30: 12, d90: 42 },
            last_action_time: 1764899000,
        },
    ],
    newest: [],
    holders: {
        coin: 'TBTC',
        tick: 'XCHAIN',
        status: 'ok',
        holder_count: 54,
        rows: [],
    },
};

afterEach(cleanup);

function cloneFixture(changes = {}) {
    return { ...fixture, ...changes };
}

describe('AddressActivityHero', () => {
    it('renders the selected activity figure, grid, tiles, and chain split', () => {
        render(<AddressActivityHero data={fixture} />);

        const total = screen.getByText('of 97');
        expect(total.previousElementSibling.textContent).toBe('21');
        expect(screen.getByText('last 30 days against all time')).toBeTruthy();

        const grid = screen.getByRole('img', {
            name: '21 of 97 used addresses acted in the last 30 days',
        });
        const squares = [...grid.querySelectorAll('span')];
        expect(squares).toHaveLength(97);
        expect(squares.filter(
            (square) => square.style.background !== 'var(--xc-border)',
        )).toHaveLength(21);

        const tiles = screen.getByRole('group', { name: 'Activity window' });
        expect(within(tiles).getAllByRole('button')).toHaveLength(4);
        expect(within(tiles).getByRole('button', {
            name: '21 active, 30 days',
            pressed: true,
        })).toBeTruthy();

        const bitcoinBar = screen.getByRole('img', {
            name: 'Bitcoin: 9 of 63 used addresses active',
        });
        const litecoinBar = screen.getByRole('img', {
            name: 'Litecoin: 0 of 6 used addresses active',
        });
        const dogecoinBar = screen.getByRole('img', {
            name: 'Dogecoin: 12 of 28 used addresses active',
        });
        expect(within(bitcoinBar.parentElement.parentElement).getByText(
            '14 percent of used addresses',
        )).toBeTruthy();
        expect(within(litecoinBar.parentElement.parentElement).getByText(
            /No address acted in 30 days; last action/,
        )).toBeTruthy();
        expect(within(dogecoinBar.parentElement.parentElement).getByText(
            '43 percent of used addresses',
        )).toBeTruthy();
    });

    it('updates every window-sensitive figure when a tile is selected', () => {
        render(<AddressActivityHero data={fixture} />);

        fireEvent.click(screen.getByRole('button', { name: '16 active, 7 days' }));

        const total = screen.getByText('of 97');
        expect(total.previousElementSibling.textContent).toBe('16');
        expect(screen.getByText('last 7 days against all time')).toBeTruthy();
        expect(screen.getByRole('img', {
            name: '16 of 97 used addresses acted in the last 7 days',
        })).toBeTruthy();
        expect(screen.getByRole('img', {
            name: 'Bitcoin: 5 of 63 used addresses active',
        })).toBeTruthy();
        expect(screen.getByRole('button', {
            name: '16 active, 7 days',
            pressed: true,
        })).toBeTruthy();
    });

    it('omits the chain breakdown for one-chain data', () => {
        render(<AddressActivityHero data={cloneFixture({ chains: [fixture.chains[0]] })} />);

        expect(screen.queryByRole('img', { name: /used addresses active/ })).toBeNull();
        expect(screen.queryByText('Bitcoin')).toBeNull();
    });

    it('shows the first action date in the card note', () => {
        render(<AddressActivityHero data={fixture} />);

        expect(screen.getByText(/since the first action on Aug 24/)).toBeTruthy();
        expect(screen.getByText(/Holders that never sent are not counted yet/)).toBeTruthy();
    });

    it('describes the square scale for large totals', () => {
        render(<AddressActivityHero data={cloneFixture({ used_total: 5000 })} />);

        expect(screen.getByText(
            'One square per 25 used addresses; lit squares acted in the last 30 days.',
        )).toBeTruthy();
    });

    it('renders loading, unavailable, and empty states', () => {
        const view = render(<AddressActivityHero data={null} />);
        const loading = screen.getByText('Loading address activity');
        expect(loading.getAttribute('aria-busy')).toBe('true');

        view.rerender(<AddressActivityHero data={cloneFixture({
            used_total: null,
            chains: fixture.chains.map((chain) => ({ ...chain, failed: true })),
        })} />);
        expect(screen.getByText('Address activity is not available right now.')).toBeTruthy();
        expect(screen.queryByRole('group', { name: 'Activity window' })).toBeNull();

        view.rerender(<AddressActivityHero data={cloneFixture({
            used_total: 0,
            active: { h24: 0, d7: 0, d30: 0, d90: 0 },
            chains: fixture.chains.map((chain) => ({
                ...chain,
                used_total: 0,
                active: { h24: 0, d7: 0, d30: 0, d90: 0 },
            })),
        })} />);
        expect(screen.getByText('No address has sent an action yet.')).toBeTruthy();
        expect(screen.queryByRole('group', { name: 'Activity window' })).toBeNull();
    });
});
