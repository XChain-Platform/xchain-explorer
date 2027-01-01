// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { createElement } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveLocation } from '../../src/shell/legacy.js';
import { Router } from '../../src/shell/Router.jsx';
import { DispenserHeader } from '../../src/templates/details/DispenserHeader.jsx';

const context = {
    rememberedNetwork: 'mainnet',
    defaultNetwork: 'testnet',
    coinNetwork: (code) => ({ TDOGE: 'testnet' })[code] ?? null,
    listConfig: () => null,
    detailConfig: () => null,
};

function resolve(pathname) {
    return resolveLocation({ pathname, search: '' }, context);
}

afterEach(cleanup);

describe('legacy shop route', () => {
    const address = 'nWuW1nUtDapajC99Vq99UHAAgXV35x3AS8';
    const expected = {
        kind: 'page',
        page: 'shop',
        coin: 'TDOGE',
        network: 'testnet',
        id: address,
    };

    it('resolves a shop address with or without a trailing slash', () => {
        expect(resolve(`/TDOGE/shop/${address}`)).toEqual(expected);
        expect(resolve(`/TDOGE/shop/${address}/`)).toEqual(expected);
    });

    it('keeps shop registered alongside identified legacy pages', () => {
        expect(resolve(`/TDOGE/address/${address}`).page).toBe('address');
        expect(resolve(`/TDOGE/shop/${address}`).page).toBe('shop');
    });

    it.each(['/TDOGE/shop', '/TDOGE/shop/a/b', '/NOPE/shop/x'])(
        'keeps invalid shop path %s at not-found',
        (pathname) => {
            expect(resolve(pathname)).toEqual({ kind: 'notfound' });
        },
    );

    it('renders the shop page through the default router', async () => {
        const client = { read: vi.fn().mockResolvedValue({ data: [], total: 0 }) };
        window.history.replaceState(null, '', `/TDOGE/shop/${address}`);

        render(createElement(Router, {
            client,
            config: { defaultNetwork: 'testnet', legacyBase: 'https://legacy.example' },
        }));

        expect(await screen.findByRole('heading', { name: 'No open dispensers' }))
            .toBeTruthy();
        expect(client.read).toHaveBeenCalledWith(
            'addressDispensers',
            { COIN: 'TDOGE', QUERY: address },
            { query: { open: 1, sortorder: 'asc', limit: 100 }, signal: expect.any(AbortSignal) },
        );
    });

    it('sends a dispenser path that names an address to the overview there', () => {
        for (const [coin, named] of [
            ['TDOGE', address],
            ['BTC', 'bc1q2ketcccek4x636xuq27ywexk4sy0e2mg0npv7t'],
            ['LTC', 'ltc1qw508d6qejxtdg4y5r3zarvary0c5xw7kgmn4n9'],
        ]) {
            const routes = { ...context, coinNetwork: () => 'mainnet' };
            expect(resolveLocation({ pathname: `/${coin}/dispenser/${named}`, search: '' }, routes))
                .toEqual({ kind: 'redirect', to: `/${coin}/shop/${named}` });
        }
        expect(resolve('/TDOGE/dispenser/3018').kind).not.toBe('redirect');
        expect(resolve(`/TDOGE/dispenser/${'a1'.repeat(32)}`).kind).not.toBe('redirect');
    });

    it('links a dispenser note to the address storefront', () => {
        const client = { read: vi.fn(() => new Promise(() => {})) };
        const data = {
            action_index: '3018',
            block_index: '1',
            source: 'owner',
            get_address: address,
            give_tick: 'SN1CKERS',
            give_amount: '1',
            give_escrow: '10',
            get_amount: '0.0000193',
            get_coin: 'DOGE',
            status: 'valid',
            state: { status: 'open', give_remaining: '10' },
        };

        render(createElement(DispenserHeader, { data, coin: 'TDOGE', client }));

        expect(screen.getByRole('link', {
            name: 'See everything for sale at this address',
        }).getAttribute('href')).toBe(`/TDOGE/shop/${address}`);
    });
});
