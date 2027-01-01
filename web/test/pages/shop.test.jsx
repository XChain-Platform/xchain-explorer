// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ShopPage } from '../../src/pages/shop/ShopPage.jsx';
import { openMenu } from '../dispenser/currencyPick.js';
import { withOffers } from '../dispenser/offerAnswers.js';

const COIN = 'TDOGE';
const ADDRESS = 'nWuW1nUtDapajC99Vq99UHAAgXV35x3AS8';

function machine(overrides = {}) {
    return {
        action_index: 3018,
        status: 'valid',
        get_amount: '0.0000193',
        current_expiration: 4102444800,
        payment_limits: { blocked_by: null, changing: false, buyers: [] },
        give_amount: '1',
        give_escrow: '100',
        state: { status: 'open', give_remaining: '100' },
        give_ownership: 0,
        get_coin: 'DOGE',
        get_address: ADDRESS,
        get_tick: null,
        give_tick: 'SN1CKERS',
        fiat_amount: null,
        ...overrides,
    };
}

function machines() {
    return [
        machine(),
        machine({
            action_index: 3032,
            get_amount: '0.00001929',
            give_tick: '*TW1ZZLERS*',
            give_escrow: '29',
            state: { status: 'open', give_remaining: '29' },
        }),
    ];
}

function stubClient(rows = machines()) {
    return {
        read: vi.fn(withOffers((endpoint) => Promise.resolve(endpoint === 'addressDispensers'
            ? { data: rows, total: rows.length }
            : { data: [], total: 0 }))),
        readNetwork: vi.fn(() => Promise.resolve({ coin: {}, network: { time: Math.floor(Date.now() / 1000) } })),
    };
}

const result = () => screen.getByRole('region', { name: 'What the payment buys' });

afterEach(cleanup);

describe('ShopPage', () => {
    it('loads the shelf once and starts with the cheapest purchase', async () => {
        const client = stubClient();
        render(<ShopPage coin={COIN} id={ADDRESS} client={client} />);

        expect(await screen.findByText('Dispensers at this address')).toBeTruthy();
        expect(screen.getByRole('heading', { name: '2 dispensers' })).toBeTruthy();
        expect(screen.getByRole('img', { name: 'Payment address QR code' })).toBeTruthy();
        expect(screen.getByRole('textbox', { name: 'Amount to send' }).value)
            .toBe('0.00001929');
        // With one thing to send there is no choice, only its name beside the amount.
        expect(screen.queryByRole('button', { name: /^What to send/ })).toBeNull();
        expect(document.getElementById('shop-unit').textContent).toBe('DOGE');
        expect(within(result()).getAllByText('1 *TW1ZZLERS*')).toHaveLength(2);
        expect(within(result()).getAllByRole('listitem')).toHaveLength(2);
        expect((await screen.findByRole('link', { name: 'SN1CKERS' })).getAttribute('href'))
            .toBe(`/${COIN}/token/SN1CKERS`);
        expect(screen.getAllByRole('link', { name: 'Dispenser #3018' })[0].getAttribute('href'))
            .toBe(`/${COIN}/dispenser/3018`);
        expect(client.read.mock.calls).toEqual([
            ['dispensersAccepted', { COIN }, { query: { address: ADDRESS }, signal: expect.any(AbortSignal) }],
            ['dispensers', { COIN }, {
                query: { address: ADDRESS, open: 1, accepts: 'coin', order: 'oldest', limit: 100 },
                signal: expect.any(AbortSignal),
            }],
            ['addressMempool', { COIN, QUERY: ADDRESS }, { signal: expect.any(AbortSignal) }],
            ['dispensers', { COIN }, {
                query: { address: ADDRESS, open: 1, order: 'oldest', page: 1, limit: 12 }, signal: expect.any(AbortSignal),
            }],
        ]);
    });

    it('re-plans two SN1CKERS without making another read', async () => {
        const client = stubClient();
        render(<ShopPage coin={COIN} address={ADDRESS} client={client} />);

        const input = await screen.findByRole('textbox', { name: 'Amount to send' });
        fireEvent.change(input, { target: { value: '0.0000386' } });

        expect(within(result()).getAllByText('2 SN1CKERS')).toHaveLength(2);
        expect(result().textContent).toContain('2 purchases for 0.0000386 DOGE');
        expect(client.read).toHaveBeenCalledTimes(4);
    });

    it('lists native coin first and re-plans token payments at token decimals', async () => {
        const client = stubClient([
            machine({ get_coin: 'DOGE' }),
            machine({
                action_index: 3040,
                get_coin: 'DOGE',
                get_tick: 'PAY',
                get_decimals: '3',
                get_amount: '0.125',
                give_tick: 'BACON',
            }),
            machine({
                action_index: 3050,
                get_coin: 'DOGE',
                get_tick: 'PAY',
                get_decimals: '3',
                get_amount: '0.250',
                give_tick: 'EGGS',
                state: { status: 'cancelling', give_remaining: '100' },
            }),
        ]);
        render(<ShopPage coin={COIN} id={ADDRESS} client={client} />);

        await screen.findByRole('textbox', { name: 'Amount to send' });
        const options = openMenu();
        expect(options.map((option) => option.textContent)).toEqual(['DOGE1 dispenser', 'PAY2 dispensers']);
        expect(options.map((option) => option.querySelectorAll('img').length)).toEqual([1, 1]);
        expect(screen.queryByText(/^Send the token/)).toBeNull();

        const list = screen.getByRole('listbox', { name: 'What to send' });
        expect(document.activeElement).toBe(list);
        fireEvent.keyDown(list, { key: 'ArrowDown' });
        fireEvent.keyDown(list, { key: 'Enter' });
        expect(await screen.findByText('Send the token PAY, not DOGE.')).toBeTruthy();

        expect(screen.getByRole('textbox', { name: 'Amount to send' }).value).toBe('0.125');
        expect(within(result()).getAllByText('1 BACON')).toHaveLength(2);
        expect(screen.getByRole('article', { name: 'Dispenser 3050' })).toBeTruthy();
        expect(client.read).toHaveBeenCalledTimes(6);
    });

    it('leaves a fiat-priced machine out of the default amount', async () => {
        const client = stubClient([
            machine(),
            machine({
                action_index: 3032,
                get_amount: '0.00001',
                fiat_amount: '1.25',
                fiat_code: 'USD',
                give_tick: '*TW1ZZLERS*',
            }),
        ]);
        render(<ShopPage coin={COIN} id={ADDRESS} client={client} />);

        const input = await screen.findByRole('textbox', { name: 'Amount to send' });
        expect(input.value).toBe('0.0000193');
        expect(screen.getByText('Price in dollars')).toBeTruthy();
        expect(client.read).toHaveBeenCalledTimes(4);
    });

    it('shows an address link when there are no open machines', async () => {
        const client = stubClient([
            machine({ state: { status: 'closed', give_remaining: '0' } }),
        ]);
        render(<ShopPage coin={COIN} id={ADDRESS} client={client} />);

        expect(await screen.findByRole('heading', { name: 'No open dispensers' }))
            .toBeTruthy();
        const link = screen.getByRole('link', { name: 'View address details' });
        expect(link.getAttribute('href')).toBe(`/${COIN}/address/${ADDRESS}`);
        await waitFor(() => expect(client.read).toHaveBeenCalledTimes(3));
    });

    it('normalizes flat API status and renders large stock counts exactly', async () => {
        const row = machine({
            state: undefined,
            current_status: 'CANCELLING',
            give_escrow: '9007199254740993',
            escrow_remaining: '9007199254740993',
        });
        const client = stubClient([row]);
        render(<ShopPage coin={COIN} id={ADDRESS} client={client} />);

        expect(await screen.findByText('9007199254740993 left')).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Dispenser at this address' })).toBeTruthy();
    });
});
