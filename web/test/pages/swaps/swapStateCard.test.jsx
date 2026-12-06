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

import { SwapStateCard } from '../../../src/pages/swaps/SwapStateCard.jsx';

afterEach(cleanup);

describe('SwapStateCard', () => {
    it('renders the mockup state order, folds live states, and omits zero bar segments', () => {
        const view = render(<SwapStateCard data={{
            coins: ['TBTC', 'TLTC', 'TDOGE'],
            total: 16,
            live: 0,
            by_state: {
                open: 0,
                cancelling: 0,
                expiring: 0,
                complete: 12,
                cancelled: 3,
                expired: 0,
                invalid: 1,
                unknown: 0,
            },
            next_expiry: null,
        }} />);
        const legend = view.getByRole('list', { name: 'Swap states' });
        const items = within(legend).getAllByRole('listitem');
        const bar = view.getByRole('img', { name: 'Swaps by state' });

        expect(view.getByRole('heading', { name: 'Swaps by state' })).toBeTruthy();
        expect(view.getByText('all time')).toBeTruthy();
        expect(items.map((item) => item.textContent)).toEqual([
            'complete12',
            'open0',
            'cancelled3',
            'expired0',
            'invalid1',
        ]);
        expect(items.map((item) => item.querySelector('span').style.background)).toEqual([
            'var(--xc-success)',
            'var(--xc-info)',
            'var(--xc-warning)',
            'var(--xc-text-muted)',
            'var(--xc-danger-fg)',
        ]);
        expect([...bar.querySelectorAll('[data-segment]')].map((part) => (
            part.getAttribute('data-segment')
        ))).toEqual(['complete', 'cancelled', 'invalid']);
        expect(view.getByText('No swap is open, so nothing is expiring soon.')).toBeTruthy();
        expect(view.queryByText(/needs new endpoint/u)).toBeNull();
    });

    it('folds cancelling and expiring counts into open and shows positive unknown counts', () => {
        const view = render(<SwapStateCard data={{
            coins: ['TBTC', 'TLTC', 'TDOGE'],
            total: 12,
            live: 6,
            by_state: {
                open: 1,
                cancelling: 2,
                expiring: 3,
                complete: 4,
                cancelled: 0,
                expired: 0,
                invalid: 0,
                unknown: 2,
            },
            next_expiry: null,
        }} />);
        const legend = view.getByRole('list', { name: 'Swap states' });

        expect(within(legend).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
            'complete4',
            'open6',
            'cancelled0',
            'expired0',
            'invalid0',
            'unknown2',
        ]);
        expect(within(legend).getAllByRole('listitem').at(-1)
            .querySelector('span').style.background).toBe('var(--xc-border-strong)');
        expect([...view.getByRole('img', { name: 'Swaps by state' })
            .querySelectorAll('[data-segment]')].map((part) => (
            part.getAttribute('data-segment')
        ))).toEqual(['complete', 'open', 'unknown']);
        expect(view.getByText('6 open swaps, none with an expiration ahead.')).toBeTruthy();
    });

    it('links the next expiry and names its chain on a network view', () => {
        const view = render(<SwapStateCard data={{
            coins: ['TBTC', 'TLTC', 'TDOGE'],
            total: 2,
            live: 2,
            by_state: {
                open: 2,
                cancelling: 0,
                expiring: 0,
                complete: 0,
                cancelled: 0,
                expired: 0,
                invalid: 0,
                unknown: 0,
            },
            next_expiry: {
                coin: 'TDOGE',
                action_index: '5700/next',
                expiration: 1797000000,
            },
        }} />);
        const link = view.getByRole('link', { name: '5700/next' });

        expect(link.getAttribute('href')).toBe('/TDOGE/action/5700%2Fnext');
        expect(link.closest('p').textContent).toBe(
            '2 open swaps. Next to expire: swap 5700/next on Dogecoin, 2026-12-11 14:40 UTC.',
        );
    });

    it('uses singular wording and omits the chain on a one-chain view', () => {
        const view = render(<SwapStateCard data={{
            coins: ['TDOGE'],
            total: 1,
            live: 1,
            by_state: {
                open: 1,
                cancelling: 0,
                expiring: 0,
                complete: 0,
                cancelled: 0,
                expired: 0,
                invalid: 0,
                unknown: 0,
            },
            next_expiry: {
                coin: 'TDOGE',
                action_index: '5700',
                expiration: 1797000000,
            },
        }} />);

        expect(view.getByRole('link', { name: '5700' }).closest('p').textContent).toBe(
            '1 open swap. Next to expire: swap 5700, 2026-12-11 14:40 UTC.',
        );
        expect(view.queryByText(/Dogecoin/u)).toBeNull();
    });

    it('uses singular wording when no open swap has an expiration ahead', () => {
        const view = render(<SwapStateCard data={{
            coins: ['TDOGE'],
            total: 1,
            live: 1,
            by_state: {
                open: 1,
                cancelling: 0,
                expiring: 0,
                complete: 0,
                cancelled: 0,
                expired: 0,
                invalid: 0,
                unknown: 0,
            },
            next_expiry: null,
        }} />);

        expect(view.getByText('1 open swap, none with an expiration ahead.')).toBeTruthy();
    });

    it('renders the empty and loading states without a chart or legend', () => {
        const view = render(<SwapStateCard data={{
            coins: ['TDOGE'],
            total: 0,
            live: 0,
            by_state: {
                open: 0,
                cancelling: 0,
                expiring: 0,
                complete: 0,
                cancelled: 0,
                expired: 0,
                invalid: 0,
                unknown: 0,
            },
            next_expiry: null,
        }} />);

        expect(view.getByText('No swaps yet.')).toBeTruthy();
        expect(view.queryByRole('img', { name: 'Swaps by state' })).toBeNull();
        expect(view.queryByRole('list', { name: 'Swap states' })).toBeNull();

        view.rerender(<SwapStateCard data={null} />);
        const loading = view.getByText('Loading');
        expect(loading.getAttribute('aria-busy')).toBe('true');
        expect(view.queryByRole('img', { name: 'Swaps by state' })).toBeNull();
        expect(view.queryByRole('list', { name: 'Swap states' })).toBeNull();
    });
});
