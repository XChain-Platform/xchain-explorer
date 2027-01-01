// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ShopPage } from '../../src/pages/shop/ShopPage.jsx';
import { codeOf, drawnCode } from '../dispenser/drawnCode.js';
import { sendMenu } from '../dispenser/currencyPick.js';
import { withOffers } from '../dispenser/offerAnswers.js';
import { expectUnsure } from '../dispenser/paymentPlace.js';

const COIN = 'BTC';
const OWNER = 'bc1q54485h9ntcnv6euhtvrz5ffk3082wkez3ax7xa';
const PAY = 'bc1q2ketcccek4x636xuq27ywexk4sy0e2mg0npv7t';
const FREE = Object.freeze({ blocked_by: null, changing: false, buyers: [] });
const LIMITED = Object.freeze({ ...FREE, buyers: ['dispenser'] });
const now = () => Math.floor(Date.now() / 1000);

function row(overrides = {}) {
    return {
        action: 'DISPENSER', action_index: '100', status: 'valid', source: OWNER, address: PAY,
        give_tick: 'XCHAIN', give_coin: 'BTC', give_amount: '1', give_escrow: '10', give_ownership: 0,
        get_coin: 'BTC', get_tick: null, get_amount: '0.001', fiat_amount: null, fiat_code: null,
        oracle_address: null, price_stale: false, current_status: 'open', escrow_remaining: '10',
        current_expiration: now() + 1e6, payment_limits: FREE, ...overrides,
    };
}

async function open(rows, { blockTime = now() } = {}) {
    const client = {
        read: vi.fn(withOffers((endpoint) => Promise.resolve({
            addressDispensers: { data: rows, total: rows.length }, token: { info: { decimals: 8 } },
        }[endpoint] ?? { data: [], total: 0 }))),
        readNetwork: vi.fn(() => Promise.resolve({ coin: {}, network: { time: blockTime } })),
    };
    const { container } = render(<ShopPage coin={COIN} id={PAY} client={client} />);
    await act(async () => { await new Promise((resolve) => { setTimeout(resolve, 0); }); });
    return {
        container,
        cautions: container.querySelector('[class*="cautions"]'),
        payment: screen.queryByRole('region', { name: 'Payment' })?.firstElementChild,
    };
}

const NOTE = 'This code holds the address only.';

const CASES = [
    ['no message', () => [row()], {}, []],
    ['limits and little stock', () => [row({ escrow_remaining: '1', payment_limits: LIMITED })], {}, []],
    ['one message', () => [row()], { blockTime: now() - (7 * 3600) }, [/^The newest block known here/]],
];
const result = () => screen.getByRole('region', { name: 'What the payment buys' });

afterEach(cleanup);

const CSS = readFileSync('web/src/pages/shop/overview.module.css', 'utf8');
const RECEIPT = readFileSync('web/src/pages/shop/receipt.module.css', 'utf8');
const rule = (css, name) => css.match(new RegExp(`^\\.${name} \\{([^}]*)\\}`, 'm'))[1];

describe('the payment box of an address', () => {
    it.each(CASES)('holds the code, its choice, the amount and the address in the same order with %s', async (name, rows, options) => {
        const { payment } = await open(rows(), options);
        const limited = /limits/.test(name);
        const [code, choice, ...rest] = payment.children;
        expect(code).toBe(screen.getByRole('img', { name: 'Payment address QR code' }));
        expect(choice.textContent).toBe(limited ? NOTE : 'Address and amountAddress only');
        expect(rest.map(({ textContent }) => textContent))
            .toEqual(['How to buy', limited ? 'Send to this address' : 'Send exactly0.001 BTC', PAY]);
    });

    it('comes after the amount and the warnings and before the receipt and the list, in this order', async () => {
        const { container, cautions, payment } = await open([
            row({ current_status: 'cancelling' }), row({ action_index: '101', get_tick: 'PEPECASH' }),
        ]);
        expect(cautions.textContent).toContain('Dispenser #100 is closing.');
        const order = [
            screen.getByRole('textbox', { name: 'Amount to send' }), sendMenu(), cautions, payment, result(),
            container.querySelector('article'),
        ];
        order.slice(1).forEach((node, index) => expect(
            order[index].compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy());
    });

    it('says with a token what not to send', async () => {
        const { payment } = await open([row({ get_tick: 'PEPECASH', get_amount: '5' })]);
        expect([...payment.children].slice(1).map(({ textContent }) => textContent))
            .toEqual([NOTE, 'How to buy', 'Send exactly5 PEPECASH', PAY, 'Send the token PEPECASH, not BTC.']);
    });

    it.each(CASES)('stands after the messages with %s', async (name, rows, options, expected) => {
        const { cautions, payment } = await open(rows(), options);
        const messages = [...cautions.querySelectorAll('p')].filter((node) => !/^It depends on your address/.test(node.textContent));
        expect(messages).toHaveLength(expected.length);
        expected.forEach((text, index) => expect(messages[index].textContent).toMatch(text));
        expect(payment.textContent).not.toMatch(/newest block/);
    });

    it('keeps the result of the amount outside, where it cannot move the code', async () => {
        const { payment } = await open([row()]);
        fireEvent.change(screen.getByRole('textbox'), { target: { value: '0' } });
        expect(result().textContent).toBe('You getNot enough for a purchase yet. It starts at 0.001 BTC.');
        expect(screen.getByRole('button', { name: 'Use 0.001 BTC' }).compareDocumentPosition(payment) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(payment.contains(result())).toBe(false);
    });

    it.each([
        ['nothing is for sale', () => [row({ payment_limits: { ...FREE, changing: true } })]],
        ['the address only owns dispensers', () => [row({ address: OWNER, source: PAY })]],
    ])('is absent when %s', async (name, rows) => {
        const { container } = await open(rows());
        expect(container.querySelector('svg[role="img"]')).toBeNull();
        expect(screen.queryByRole('textbox')).toBeNull();
        expect(container.textContent).not.toMatch(/Send to this address|You send|You get/);
    });

    it('stands on the right from 1024 pixels on, in a box of one height, and never follows the page', () => {
        expect(rule(CSS, 'upper')).toMatch(/min-height: 450px;/);
        expect(rule(CSS, 'upper')).toMatch(/'choice receipt pay'/);
        expect(rule(CSS, 'upper')).toMatch(/grid-template-columns: 20rem minmax\(0, 1fr\) 22\.5rem;/);
        expect(CSS).not.toMatch(/sticky|fixed;/);
        const narrow = CSS.split('@media (max-width: 1023px) {')[1].split('@media')[0];
        expect(narrow).toMatch(/\.upper \{\s*display: flex;[^}]*flex-direction: column;/);
        expect(narrow).not.toMatch(/order:/);
    });

    it('leaves the whole width to the list, three, two or one beside each other', () => {
        expect(rule(CSS, 'page')).toContain('grid-template-columns: minmax(0, 1fr);');
        expect(rule(CSS, 'cards')).toContain('grid-template-columns: repeat(var(--columns), minmax(0, 1fr));');
        expect(CSS).toMatch(/max-width: 1200px[\s\S]*\.cards \{\s*grid-template-columns: repeat\(min\(2, var\(--columns\)\)/);
        expect(CSS).toMatch(/max-width: 720px[\s\S]*\.cards \{\s*grid-template-columns: minmax\(0, 1fr\);/);
    });

    it('has a receipt that scrolls alone, with the total outside of what scrolls', async () => {
        await open([row()]);
        expect(rule(RECEIPT, 'body')).toMatch(/overflow-y: auto;/);
        expect(result().querySelector('footer').textContent).toBe('1 dispenser0.001 BTC');
        expect(result().querySelector('[class*="body"]').contains(result().querySelector('footer'))).toBe(false);
        expect(CSS).toMatch(/\.receipt > section \{\s*position: absolute;\s*inset: 0;/);
    });

    it('is not widened by a very long token name', () => {
        expect(rule(RECEIPT, 'text')).toContain('grid-template-columns: minmax(0, 1fr);');
        expect(rule(RECEIPT, 'useAmount')).toMatch(/max-width: 100%;[\s\S]*overflow-wrap: anywhere;/);
        expect(rule(CSS, 'choice')).toContain('grid-template-columns: minmax(0, 1fr);');
    });
});

describe('the QR code of an address', () => {
    const TYPED = [
        ['0.001', '0.001'], ['0.00200000', '0.002'], ['2', '2'], ['0.12345678', '0.12345678'], ['1.', '1'],
    ];
    const drawn = () => drawnCode(screen.getByRole('img', { name: 'Payment address QR code' }));
    const type = (value) => fireEvent.change(screen.getByRole('textbox'), { target: { value } });

    it.each(TYPED)('holds the amount %s from the calculator', async (typed, amount) => {
        await open([row()]);
        type(typed);
        expect(drawn()).toEqual(codeOf(`bitcoin:${PAY}?amount=${amount}`));
        expect(screen.getByRole('textbox').value).toBe(typed);
        expect(result().textContent).toContain(`for ${Math.min(0.01, Math.floor(Number(amount) * 1000) / 1000)} BTC`);
    });

    it('holds a very small amount', async () => {
        await open([row({ get_amount: '0.00000546' })]);
        expect(screen.getByRole('textbox').value).toBe('0.00000546');
        expect(drawn()).toEqual(codeOf(`bitcoin:${PAY}?amount=0.00000546`));
    });

    it.each([
        ['the result depends on the buyer', '0.001', () => [row({ payment_limits: LIMITED })]],
        ['a part of the result depends on the buyer', '0.002', () => [
            row({ escrow_remaining: '1' }), row({ action_index: '101', payment_limits: LIMITED }),
        ]],
        ['the amount is in a token', '5', () => [row({ get_tick: 'PEPECASH', get_amount: '5' })]],
    ])('holds the address only and says so when %s', async (name, typed, rows) => {
        const { payment } = await open(rows());
        type(typed);
        expect(drawn()).toEqual(codeOf(PAY));
        expect(screen.queryByRole('radiogroup')).toBeNull();
        expect(payment.children[1].textContent).toBe(NOTE);
    });

    it.each([
        ['no amount is entered', '', () => [row()], /^Enter an amount to see/],
        ['the amount buys nothing', '0.0005', () => [row()], /^This amount buys nothing, and no payment is returned\.$/],
        ['the amount is not a number', '0,5', () => [row()], /^This amount buys nothing/],
        ['the amount is finer than the coin', '0.0010000001', () => [row()], /^This amount buys nothing/],
        ['the price is in dollars', '0.001', () => [row({ fiat_amount: '5.00', fiat_code: 'USD', get_amount: '0' })], undefined],
    ])('holds the address only, after a sentence, when %s', async (name, typed, rows, words) => {
        const { payment } = await open(rows());
        type(typed);
        expectUnsure(PAY, words);
        expect(payment.children[1].textContent).toBe(NOTE);
    });

    it('keeps the choice of the visitor while the amount changes', async () => {
        await open([row()]);
        fireEvent.click(screen.getByRole('radio', { name: 'Address only' }));
        type('0.002');
        expect(drawn()).toEqual(codeOf(PAY));
        type('');
        type('0.003');
        expect(screen.getByRole('radio', { name: 'Address only' }).getAttribute('aria-checked')).toBe('true');
        fireEvent.click(screen.getByRole('radio', { name: 'Address and amount' }));
        expect(drawn()).toEqual(codeOf(`bitcoin:${PAY}?amount=0.003`));
    });
});
