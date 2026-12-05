// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ShopPage } from '../../src/pages/shop/ShopPage.jsx';

const COIN = 'TDOGE';
const ADDRESS = 'nWuW1nUtDapajC99Vq99UHAAgXV35x3AS8';

function machine(overrides = {}) {
    return {
        action_index: 3018,
        get_amount: '0.0000193',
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
        read: vi.fn().mockResolvedValue({ data: rows, total: rows.length }),
    };
}

afterEach(cleanup);

describe('ShopPage', () => {
    it('loads the shelf once and renders the default calculator and receipt', async () => {
        const client = stubClient();
        render(<ShopPage coin={COIN} id={ADDRESS} client={client} />);

        expect(await screen.findByText('VENDING MACHINES AT THIS ADDRESS')).toBeTruthy();
        expect(screen.getByText(/2 machines open/)).toBeTruthy();
        expect(screen.getByRole('img', { name: 'Address QR code' })).toBeTruthy();
        expect(screen.getByRole('textbox', { name: 'Amount to send' }).value)
            .toBe('0.00001929');
        const picker = screen.getByRole('combobox', { name: 'Pay with' });
        expect(picker.selectedOptions[0].textContent).toBe('DOGE');

        const stylesheet = readFileSync('web/src/pages/shop/shop.module.css', 'utf8');
        const pickerRule = stylesheet.match(
            /(?:^|\})\s*\.paymentInput select\s*\{([^}]*)\}/,
        )?.[1] ?? '';
        expect(pickerRule).toMatch(/min-width:\s*max-content/);
        expect(pickerRule).not.toMatch(/(?:^|;)\s*width:\s*\d/);
        expect(screen.getByText('1 *TW1ZZLERS*', { selector: 'span' })).toBeTruthy();

        const receipt = screen.getByRole('complementary');
        expect(within(receipt).getByText('RECEIPT PREVIEW')).toBeTruthy();
        expect(within(receipt).getByText('+1')).toBeTruthy();
        expect(within(receipt).getByText('1 of 2 machines trigger.')).toBeTruthy();
        expect(within(receipt).getByText(/Raise the amount to include SN1CKERS/)).toBeTruthy();
        expect(screen.getByRole('link', { name: 'SN1CKERS' }).getAttribute('href'))
            .toBe(`/${COIN}/token/SN1CKERS`);
        expect(screen.getByRole('link', { name: 'machine #3018' }).getAttribute('href'))
            .toBe(`/${COIN}/dispenser/3018`);
        expect(client.read.mock.calls).toEqual([[
            'addressDispensers',
            { COIN, QUERY: ADDRESS },
            { query: { limit: 500 } },
        ]]);
    });

    it('re-plans two SN1CKERS without making another read', async () => {
        const client = stubClient();
        render(<ShopPage coin={COIN} address={ADDRESS} client={client} />);

        const input = await screen.findByRole('textbox', { name: 'Amount to send' });
        fireEvent.change(input, { target: { value: '0.0000386' } });

        expect(screen.getByText('2 SN1CKERS', { selector: 'span' })).toBeTruthy();
        expect(within(screen.getByRole('complementary')).getByText('+2')).toBeTruthy();
        expect(client.read).toHaveBeenCalledTimes(1);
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

        const select = await screen.findByRole('combobox', { name: 'Pay with' });
        expect(within(select).getAllByRole('option').map((option) => option.value))
            .toEqual(['DOGE', 'PAY']);

        fireEvent.change(select, { target: { value: 'PAY' } });

        expect(screen.getByRole('textbox', { name: 'Amount to send' }).value).toBe('0.125');
        expect(screen.getByText('1 BACON', { selector: 'span' })).toBeTruthy();
        expect(screen.getByRole('article', { name: 'Machine 3050' })).toBeTruthy();
        expect(client.read).toHaveBeenCalledTimes(1);
    });

    it('defaults to the cheapest open price when that machine is fiat-priced', async () => {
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
        expect(input.value).toBe('0.00001');
        expect(screen.getByText('priced in USD, charged at the oracle rate')).toBeTruthy();
        expect(client.read).toHaveBeenCalledTimes(1);
    });

    it('shows an address link when there are no open machines', async () => {
        const client = stubClient([
            machine({ state: { status: 'closed', give_remaining: '0' } }),
        ]);
        render(<ShopPage coin={COIN} id={ADDRESS} client={client} />);

        expect(await screen.findByRole('heading', { name: 'No open vending machines' }))
            .toBeTruthy();
        const link = screen.getByRole('link', { name: 'View address details →' });
        expect(link.getAttribute('href')).toBe(`/${COIN}/address/${ADDRESS}`);
        await waitFor(() => expect(client.read).toHaveBeenCalledTimes(1));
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
        expect(screen.getByText(/1 machine open/)).toBeTruthy();
    });
});
