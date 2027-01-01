// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { readServing } from '../../src/dispenser/offerReads.js';
import { readAddressDispensers } from '../../src/dispenser/useAddressDispensers.js';
import { ShopPage } from '../../src/pages/shop/ShopPage.jsx';
import {
    choose, COIN, field, FREE, HELD, openPage, PAY, payment, receipt, row, rowsOf, send, serve, settle, text,
} from './overviewPage.jsx';
import { codeOf, drawnCode } from './drawnCode.js';
import { expectOnlyNamed, expectUnsure, unsureNote } from './paymentPlace.js';

const DOLLARS = Object.freeze({ fiat_amount: '5.00', fiat_code: 'USD', get_amount: '0' });
const ORACLE = Object.freeze({ fiat_code: 'USD', oracle_address: 'oracle', get_amount: '0' });
const LIMITED = Object.freeze({ payment_limits: { ...FREE, buyers: ['dispenser'] } });
const code = () => document.querySelector('svg[role="img"]');
const offer = () => screen.queryByRole('button', { name: /^Use / })?.textContent ?? null;

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
});

function expectNothingToPay() {
    expect(code()).toBeNull();
    expectOnlyNamed(PAY);
    expect(text()).not.toMatch(/send exactly|send to this address|in this payment/i);
}

describe('an amount whose result is not sure', () => {
    it.each([
        ['it reaches dispensers nobody read', () => rowsOf(1000), '1.001', 'Use 1 BTC'],
        ['it is too small for every dispenser that was read', () => rowsOf(101), '0.0005', 'Use 0.001 BTC'],
        ['the rest meets a price in dollars', () => [row(1), row(2, DOLLARS)], '0.0125', 'Use 0.01 BTC'],
        ['the rest meets an oracle price', () => [row(1), row(2, ORACLE)], '0.0125', 'Use 0.01 BTC'],
        ['the rest meets one that may not sell', () => [row(1), row(2, HELD)], '0.0125', 'Use 0.01 BTC'],
        ['the rest meets one that could not be checked', () => [row(1), row(2, { escrow_remaining: null })], '0.0125', 'Use 0.01 BTC'],
        ['the rest meets one that expires within the hour', () => [
            row(1), row(2, { current_expiration: Math.floor(Date.now() / 1000) + 1800 }),
        ], '0.0125', 'Use 0.01 BTC'],
        ['a cheaper one comes after one that may not sell', () => [
            row(1, { ...HELD, get_amount: '0.5' }), row(2, { escrow_remaining: '1000' }),
        ], '0.6', 'Use 0.499 BTC'],
        ['a price in dollars comes first', () => [row(1, DOLLARS), row(2)], '0.5', null],
        ['one that may not sell comes first', () => [row(1, HELD), row(2, { get_amount: '0.005' })], '0.5', null],
        ['a list decides and the rest meets a price in dollars', () => [row(1, LIMITED), row(2, DOLLARS)], '0.5', null],
        ['a list decides and the rest reaches dispensers nobody read', () => (
            rowsOf(101, (index) => (index === 99 ? LIMITED : {}))
        ), '5', 'Use 0.99 BTC'],
    ])('keeps the address and its code after a sentence when %s', async (name, rows, amount, offered) => {
        await openPage(rows());
        send(amount);
        expectUnsure(PAY);
        expect(receipt().textContent).toMatch(/depends on|can reach dispensers after the 100 oldest/);
        expect(offer()).toBe(offered);
        if (!offered) return;
        expect(unsureNote().textContent).toContain(offered);
        fireEvent.click(screen.getByRole('button', { name: offered }));
        const sure = offered.split(' ')[1];
        expect(field().value).toBe(sure);
        expect(drawnCode(code())).toEqual(codeOf(`bitcoin:${PAY}?amount=${sure}`));
        expect(payment().textContent).toContain(`Send exactly${sure} BTC`);
        expect(receipt().textContent).not.toMatch(/depends on|not returned/);
        expect(unsureNote()).toBeNull();
    });

    it('takes the exact amount away with the first unit too much and brings it back without it', async () => {
        await openPage(rowsOf(101));
        send('1');
        expect(payment().textContent).toContain('Send exactly1 BTC');
        send('1.00000001');
        expectUnsure(PAY);
        send('1');
        expect(drawnCode(code())).toEqual(codeOf(`bitcoin:${PAY}?amount=1`));
    });

    it('shows no code while another choice is checked, and the whole address all the time', async () => {
        const state = await openPage([row(1), row(2, { get_tick: 'PEPE', get_amount: '7' }), row(3, DOLLARS)]);
        send('0.0125');
        expectUnsure(PAY);
        state.waits.add('serving');
        choose(2);
        await settle();
        expectNothingToPay();
        state.of('serving').at(-1).answer();
        await settle();
        expect(drawnCode(code())).toEqual(codeOf(PAY));
        expect(payment().textContent).toContain('Send exactly7 PEPE');
    });
});

describe('a result that depends on who pays alone', () => {
    it('is told before the code, which holds the address only', async () => {
        await openPage([row(1, LIMITED), row(2)]);
        expect(field().value).toBe('0.001');
        for (const amount of ['0.001', '0.015']) {
            send(amount);
            const warning = [...document.querySelectorAll('p')].find((node) => /If yours is not one of them/.test(node.textContent));
            expect(warning.compareDocumentPosition(code()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
            expectUnsure(PAY);
        }
    });
});

describe('answers that contradict themselves', () => {
    const TOKEN = { get_tick: 'PAY', get_amount: '1' };

    it.each([
        ['the two answers', (state) => {
            const { read } = state.client;
            state.client.read = vi.fn(async (endpoint, ...rest) => {
                const body = await read(endpoint, ...rest);
                return endpoint === 'dispensersAccepted'
                    ? { ...body, data: body.data.map((entry) => ({ ...entry, decimals: 0 })) } : body;
            });
        }, [8]],
        ['two dispensers', () => {}, [8, 2]],
    ])('leave a payment unchecked when %s name other decimals for its token', async (name, change, decimals) => {
        const rows = decimals.map((some, index) => row(1 + index, { ...TOKEN, get_decimals: some }));
        const state = serve(rows);
        change(state);
        render(<ShopPage coin={COIN} id={PAY} client={state.client} />);
        await settle();
        send('1');
        expectNothingToPay();
        expect(receipt().textContent).toContain('What the payment buys could not be checked.');
        expect(within(payment()).getByRole('button', { name: 'Try again' })).toBeTruthy();
        expect(state.of('token')).toHaveLength(0);
    });

    it('count as no answer with a total smaller than the rows', async () => {
        const client = { read: async () => ({ data: [row(1), row(2)], total: 1 }) };
        await expect(readServing(client, COIN, PAY, { key: 'coin', code: COIN, token: false })).rejects.toThrow();
        await expect(readAddressDispensers(client, COIN, PAY)).rejects.toThrow();
        await expect(readAddressDispensers({ read: async () => ({ data: [row(1)], total: 1 }) }, COIN, PAY)).resolves.toBeTruthy();
    });
});
