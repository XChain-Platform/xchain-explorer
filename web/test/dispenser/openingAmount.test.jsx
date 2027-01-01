// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { pickCurrency, sendMenu } from './currencyPick.js';
import { codeOf, drawnCode } from './drawnCode.js';
import { expectOnlyNamed, expectUnsure } from './paymentPlace.js';
import {
    choose, field, FREE, HELD, MINUTE, openPage, pass, PAY, payment, receipt, row, rowsOf, settle, text,
} from './overviewPage.jsx';

const dollars = (amount = '5.00') => ({ fiat_amount: amount, fiat_code: 'USD', get_amount: '0' });
const ORACLE = Object.freeze({ fiat_code: 'USD', oracle_address: 'oracle', get_amount: '0' });
const LIMITED = Object.freeze({ payment_limits: { ...FREE, buyers: ['dispenser'] } });
const QUOTED = /^This page cannot say for sure what a payment buys here, as the rate counts when it arrives\.$/;
const code = () => document.querySelector('svg[role="img"]');

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe('the amount the page opens with', () => {
    it('is the lowest price, with its code at once', async () => {
        await openPage([row(1, { get_amount: '0.005' }), row(2, { get_amount: '0.002' }), row(3, { get_amount: '0.01' })]);
        expect(field().value).toBe('0.002');
        expect(drawnCode(code())).toEqual(codeOf(`bitcoin:${PAY}?amount=0.002`));
        expect(payment().textContent).toContain('Send exactly0.002 BTC');
    });

    it.each([
        ['an older one has a price in dollars', () => [row(1, dollars()), row(2), row(3, { get_amount: '0.0005' })], '0.0005'],
        ['an older one has an oracle price', () => [row(1, ORACLE), row(2)], '0.001'],
        ['an older one may not sell', () => [row(1, { ...HELD, get_amount: '0.0001' }), row(2)], '0.001'],
        ['only some buyers may use it', () => [row(1, { ...LIMITED, get_amount: '0.0004' }), row(2)], '0.0004'],
        ['it is newer than the 100 oldest ones', () => rowsOf(250, (index) => (index === 180 ? { get_amount: '0.0003' } : {})), '0.0003'],
        ['all of the 100 oldest ones have a price in dollars', () => rowsOf(102, (index) => (index < 101 ? dollars() : {})), '0.001'],
    ])('is the lowest price also without a sure result, when %s', async (name, rows, amount) => {
        await openPage(rows());
        expect(field().value).toBe(amount);
        expectUnsure(PAY);
    });

    it('has no zeros at its end', async () => {
        await openPage([row(1, { get_amount: '0.00200000' }), row(2, dollars())]);
        expect(field().value).toBe('0.002');
        fireEvent.change(field(), { target: { value: '5' } });
        fireEvent.click(screen.getByRole('button', { name: 'Use 0.02 BTC' }));
        expect(payment().textContent).toContain('Send exactly0.02 BTC');
    });

    it('leaves out a lower price at which nothing sells', async () => {
        await openPage([row(1), row(2, { ...HELD, get_amount: '0.0001' }), row(3, { get_amount: '0.0002', escrow_remaining: '0' })]);
        expect(field().value).toBe('0.001');
        expect(payment().textContent).toContain('Send exactly0.001 BTC');
    });

    it('is the lowest of what was read when the read of the lowest one fails', async () => {
        await openPage(rowsOf(101, (index) => (index === 100 ? { get_amount: '0.0003' } : {})), { fails: ['search'] });
        expect(field().value).toBe('0.001');
        expect(payment().textContent).toContain('Send exactly0.001 BTC');
    });

    it('waits with the code for the read of the lowest one', async () => {
        const state = await openPage(rowsOf(101, (index) => (index === 100 ? { get_amount: '0.0003' } : {})), { waits: ['search'] });
        expectOnlyNamed(PAY);
        state.of('search')[0].answer();
        await settle();
        expect(field().value).toBe('0.0003');
    });

    it('comes again for a token the visitor picks', async () => {
        await openPage([row(1), row(2, { get_tick: 'PEPE', get_amount: '9' }), row(3, { get_tick: 'PEPE', get_amount: '4' })]);
        pickCurrency('PEPE');
        await settle();
        expect(field().value).toBe('4');
        expect(payment().textContent).toContain('Send exactly4 PEPE');
    });

    it('is the one that reaches a dispenser the visitor chose', async () => {
        await openPage([row(1, { get_amount: '0.0001', escrow_remaining: '3' }), row(2)]);
        expect(field().value).toBe('0.0001');
        choose(2);
        await settle();
        expect(field().value).toBe('0.0013');
        expect(payment().textContent).toContain('Send exactly0.0013 BTC');
    });

    it('stays while newer checks find a lower price', async () => {
        const state = await openPage([row(1)]);
        state.rows = [row(1), row(2, { get_amount: '0.0002' })];
        await pass(MINUTE);
        expect(field().value).toBe('0.001');
    });
});

describe('the coin or token the page opens with', () => {
    it.each([
        ['the coin buys at prices in dollars only', () => [
            row(1, dollars()), row(2, { ...HELD, get_tick: 'A' }), row(3, { ...HELD, get_tick: 'B' }), row(4, { ...HELD, get_tick: 'C' }),
            row(5, { get_tick: 'D', get_amount: '5' }),
        ]],
        ['only the last of many dispensers has a fixed price', () => (
            rowsOf(301, (index) => (index === 300 ? { get_tick: 'D', get_amount: '5' } : dollars()))
        )],
    ])('is the first one with a fixed price when %s', async (name, rows) => {
        await openPage(rows());
        await settle();
        expect(sendMenu().textContent).toBe('D');
        expect(field().value).toBe('5');
        expect(payment().textContent).toContain('Send exactly5 D');
    });

    it('is the first one that sells when no price is fixed', async () => {
        await openPage([row(1, HELD), row(2, { ...dollars(), get_tick: 'A' })]);
        await settle();
        expect(sendMenu().textContent).toBe('A');
        expect(field().value).toBe('');
        expectUnsure(PAY, QUOTED);
    });
});

describe('an address where every price is in dollars', () => {
    it('opens with the code of the address, the lowest price and about how much coin it is now', async () => {
        await openPage([row(1, ORACLE), row(2, dollars('7.50')), row(3, dollars('5.00'))]);
        expect(field().value).toBe('');
        expectUnsure(PAY, QUOTED);
        expect(payment().textContent).toContain('Lowest price5 USDabout 0.0001 BTC now');
        expect(receipt().textContent).toContain('on the rate when your payment arrives');
        fireEvent.change(field(), { target: { value: '0.0001' } });
        expectUnsure(PAY);
        expect(payment().textContent).not.toContain('USD');
    });

    it('names the price of a chosen one', async () => {
        await openPage([row(1), row(2, dollars('7.50'))]);
        choose(2);
        await settle();
        expect(field().value).toBe('');
        expectUnsure(PAY, QUOTED);
        expect(payment().textContent).toContain('Price7.5 USDabout 0.00015 BTC now');
        expect(screen.getByRole('button', { name: 'Use 0.001 BTC' })).toBeTruthy();
    });

    it('names an oracle price without an amount of coin', async () => {
        await openPage([row(1, ORACLE)]);
        expectUnsure(PAY, QUOTED);
        expect(payment().textContent).toContain('PriceOracle price in USD');
        expect(payment().textContent).not.toContain('about');
    });
});

describe('the whole address', () => {
    it.each([
        ['the first answer is on its way', () => [row(1)], { waits: ['accepted'] }, 'Loading'],
        ['the payment details are on their way', () => [row(1)], { waits: ['serving'] }, 'Loading'],
        ['the first read failed', () => [row(1)], { fails: ['accepted'] }, 'Could not load'],
        ['a later read failed', () => [row(1)], { fails: ['network'] }, 'Could not load'],
        ['nothing is for sale now', () => [row(1, HELD)], {}, 'Not for sale'],
        ['nothing takes the coin or the token now', () => [row(1, HELD), row(2, { ...HELD, get_tick: 'A' })], {}, 'There is nothing to pay for'],
        ['there is no dispenser', () => [], {}, 'No open dispensers'],
    ])('is there without a payment when %s', async (name, rows, options, words) => {
        await openPage(rows(), options);
        expect(text()).toContain(words);
        expectOnlyNamed(PAY);
    });

    it('is there without a payment when the last check is old', async () => {
        const state = await openPage([row(1)]);
        state.fails.add('serving').add('network').add('addressMempool');
        await pass(4 * MINUTE);
        expect(text()).toContain('The last check is more than three minutes old.');
        expectOnlyNamed(PAY);
    });
});
