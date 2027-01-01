// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { grouped, sumsOf } from '../../src/pages/shop/receiptSums.js';
import { codeOf, drawnCode } from '../dispenser/drawnCode.js';
import { sendMenu } from '../dispenser/currencyPick.js';
import {
    cards, choose, field, HELD, openPage, PAY, payment, receipt, row, rowsOf, send, settle, sortBy, text,
} from '../dispenser/overviewPage.jsx';
import { expectUnsure } from '../dispenser/paymentPlace.js';

const code = () => document.querySelector('svg[role="img"]');
const entries = (name) => within(within(receipt()).getByRole('list', { name })).getAllByRole('listitem').map((node) => node.textContent);
const total = () => receipt().querySelector('footer').textContent;
const selected = () => screen.getAllByText('In this payment').map((tag) => Number(tag.closest('article').getAttribute('aria-label').split(' ')[1]));

beforeEach(() => { vi.useFakeTimers(); });

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe('the sums of a receipt', () => {
    const line = (tick, gets, ownership = false) => ({ tick, gets, ownership });

    it('add up every token to its last decimal', () => {
        expect(sumsOf([line('A', '0.1'), line('B', '3'), line('A', '0.2'), line('A', '1234567')]).map(({ text: words }) => words))
            .toEqual(['1,234,567.3 A', '3 B']);
        expect(sumsOf([line('A', '0.000000000000000001'), line('A', '90071992547409931')])[0].text)
            .toBe('90,071,992,547,409,931.000000000000000001 A');
    });

    it('keep the ownership of a token apart from amounts of it', () => {
        expect(sumsOf([line('A', 'Ownership of', true), line('A', '2')]).map(({ text: words }) => words))
            .toEqual(['Ownership of A', '2 A']);
    });

    it('write thousands with commas and leave the decimals alone', () => {
        expect(['12', '1234', '1234567.1234567'].map(grouped)).toEqual(['12', '1,234', '1,234,567.1234567']);
    });
});

describe('a payment with a token of a very long name', () => {
    it('keeps what not to send and both ends of the name in view', async () => {
        const name = `FIRST${'MIDDLE'.repeat(40)}LASTPART`;
        await openPage([row(1, { get_tick: name, get_amount: '5' })]);
        const words = payment().textContent;
        expect(words).toContain('Send exactly5 FIRSTMIDDLE…LASTPART');
        expect(words).toContain(`Do not send BTC. Send the token ${name}.`);
    });
});

describe('a payment to several dispensers', () => {
    it.each([[1, '0.01'], [2, '0.02'], [20, '0.2'], [100, '1']])(
        'adds up what it buys from %i of them', async (count, amount) => {
            await openPage(rowsOf(100, (index) => ({ give_tick: index % 2 ? 'FROG' : 'CAT' })));
            send(amount);
            const half = count / 2;
            expect(entries('Tokens you get')).toEqual(count === 1 ? ['10 CAT'] : [`${half * 10} CAT`, `${half * 10} FROG`]);
            expect(entries('Dispensers this payment reaches')).toHaveLength(count);
            expect(total()).toBe(`${count === 1 ? '1 dispenser' : `${count} dispensers`}${amount} BTC`);
            expect(payment().textContent).toContain(`Send exactly${amount} BTC`);
            expect(drawnCode(code())).toEqual(codeOf(`bitcoin:${PAY}?amount=${amount}`));
            expect(selected()).toEqual(cards().slice(0, count));
        },
    );

    it('says what is too much beside the total', async () => {
        await openPage(rowsOf(1));
        send('0.0105');
        expect(total()).toBe('1 dispenser0.01 BTC0.0005 BTC of it buys nothing more and is not returned.');
    });

    it('has no result, no amount and no amount in the code beyond the hundredth', async () => {
        await openPage(rowsOf(101));
        send('1.5');
        expect(within(receipt()).queryByRole('list')).toBeNull();
        expect(receipt().querySelector('footer')).toBeNull();
        expect(receipt().textContent).toContain('This amount can reach dispensers after the 100 oldest ones that take BTC.');
        expectUnsure(PAY);
        expect(screen.queryByText('In this payment')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /^Use / }));
        expect(field().value).toBe('1');
        expect(total()).toBe('100 dispensers1 BTC');
    });

    it('tells a screen reader the sums, but not every line', async () => {
        await openPage(rowsOf(6, (index) => ({ give_tick: `T${index}` })));
        send('0.06');
        expect(receipt().querySelector('[aria-live="polite"]').textContent)
            .toBe('You get 10 T0, 10 T1, 10 T2 and 3 more tokens from 6 dispensers.');
    });
});

describe('a dispenser chosen in the list', () => {
    const place = (top) => vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => ({ top, bottom: top + 400 }));
    const scroll = () => {
        const into = vi.fn();
        Element.prototype.scrollIntoView = into;
        return into;
    };
    const ROWS = () => [row(1), row(2, { get_amount: '0.005', give_tick: 'FROG' }), row(3, { get_tick: 'PEPE', get_amount: '7' })];

    afterEach(() => {
        delete Element.prototype.scrollIntoView;
        delete window.matchMedia;
    });

    it('sets the coin or token and the amount that reaches it, and gets the focus to the payment', async () => {
        await openPage(ROWS());
        choose(3);
        await settle();
        expect(sendMenu().textContent).toBe('PEPE');
        expect(field().value).toBe('7');
        expect(selected()).toEqual([3]);
        expect(document.activeElement).toBe(payment());
        choose(2);
        await settle();
        expect(sendMenu().textContent).toBe('BTC');
        expect(field().value).toBe('0.015');
        expect(receipt().textContent).toContain('0.015 BTC is the smallest payment that reaches Dispenser #2. It buys:');
        expect(selected()).toEqual([1, 2]);
    });

    it('takes a click anywhere on its card but not on its links', async () => {
        await openPage(ROWS());
        const link = within(screen.getByRole('article', { name: 'Dispenser 3' })).getByRole('link', { name: 'XCHAIN' });
        link.addEventListener('click', (event) => event.preventDefault());
        fireEvent.click(link);
        expect(sendMenu().textContent).toBe('BTC');
        fireEvent.click(screen.getByRole('article', { name: 'Dispenser 3' }));
        await settle();
        expect(sendMenu().textContent).toBe('PEPE');
    });

    it('leaves the page where it is when the payment is in view', async () => {
        await openPage(ROWS());
        const into = scroll();
        place(100);
        choose(3);
        expect(into).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(payment());
    });

    it.each([[false, 'smooth'], [true, 'auto']])(
        'brings the payment back when it is out of view, with less motion %s', async (reduced, behavior) => {
            await openPage(ROWS());
            const into = scroll();
            window.matchMedia = () => ({ matches: reduced });
            place(-900);
            const focus = vi.spyOn(payment(), 'focus');
            choose(3);
            expect(into.mock.calls).toEqual([[{ block: 'start', behavior }]]);
            expect(into.mock.contexts[0]).toBe(payment());
            expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
        },
    );

    it('measures the place of the payment after the old warning above it is gone', async () => {
        await openPage(ROWS());
        send('0.0015');
        const into = scroll();
        const warned = () => /buys nothing more/.test(document.querySelector('[class*="amountCautions"]').textContent);
        const seen = [];
        vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => {
            seen.push(warned());
            return { top: -900, bottom: -500 };
        });
        expect(warned()).toBe(true);
        choose(3);
        expect(into).toHaveBeenCalledTimes(1);
        expect(seen.at(-1)).toBe(false);
    });

    it('has no price and no button while it is not for sale', async () => {
        await openPage([row(1), row(2, { ...HELD, get_amount: '0.005' })]);
        const card = screen.getByRole('article', { name: 'Dispenser 2' });
        expect(card.textContent).toContain('Not for sale now');
        expect(card.textContent).not.toContain('0.005');
        expect(within(card).queryByRole('button')).toBeNull();
        fireEvent.click(card);
        expect(field().value).toBe('0.001');
    });

    it('says when it comes after the oldest hundred, without an exact amount', async () => {
        await openPage(rowsOf(150, (index) => (index === 149 ? { give_tick: 'LAST' } : {})));
        sortBy('Newest');
        act(() => { vi.advanceTimersByTime(1); });
        await settle();
        choose(249);
        await settle();
        expect(receipt().textContent).toContain('Dispenser #249 comes after the 100 oldest ones that take BTC');
        expect(text()).not.toContain('NaN');
    });
});
