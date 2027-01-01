// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DispenserHeader } from '../../src/templates/details/DispenserHeader.jsx';
import { codeOf, drawnCode } from './drawnCode.js';
import { withOffers } from './offerAnswers.js';
import { expectOnlyNamed } from './paymentPlace.js';

const COIN = 'BTC';
const OWNER = 'bc1q54485h9ntcnv6euhtvrz5ffk3082wkez3ax7xa';
const PAY = 'bc1q2ketcccek4x636xuq27ywexk4sy0e2mg0npv7t';
const FREE = Object.freeze({ blocked_by: null, changing: false, buyers: [] });
const LIMITED = Object.freeze({ ...FREE, buyers: ['give_tick', 'dispenser'] });
const DOLLARS = Object.freeze({ fiat_amount: '5.00', fiat_code: 'USD', get_amount: '0' });
const now = () => Math.floor(Date.now() / 1000);
const today = () => now() + (5 * 3600) + 60;

function detail({ status = 'open', left = '10', expiration = now() + 1e6, limits = FREE, ...rest } = {}) {
    return {
        action: 'DISPENSER', action_index: '100', block_index: '982564', status: 'valid', source: OWNER,
        give_tick: 'XCHAIN', give_coin: 'BTC', give_amount: '1', give_escrow: '10', give_ownership: 0,
        get_coin: 'BTC', get_tick: null, get_amount: '0.001', get_address: PAY, fiat_amount: null,
        fiat_code: null, oracle_address: null, price_stale: false,
        state: { status, give_remaining: left, expiration, payment_limits: limits },
        ...rest,
    };
}

function listed({ state, get_address: address, ...rest }) {
    return {
        ...rest, address, current_status: state.status, escrow_remaining: state.give_remaining,
        current_expiration: state.expiration, payment_limits: state.payment_limits,
    };
}

function clientFor(rows, { blockTime = now(), list } = {}) {
    return {
        read: vi.fn(withOffers((endpoint) => {
            if (endpoint !== 'addressDispensers') return Promise.resolve({ data: [], total: 0 });
            return list ? list() : Promise.resolve({ data: rows, total: rows.length });
        })),
        readNetwork: vi.fn(() => Promise.resolve({
            coin: { price: { usd: '50000' } }, network: { time: blockTime },
        })),
    };
}

async function open(data, { older = [], coin = COIN, ...options } = {}) {
    const show = (shown) => (
        <DispenserHeader data={shown} coin={coin} client={clientFor([...older, listed(shown)], options)} />
    );
    const settle = () => act(async () => { await new Promise((resolve) => { setTimeout(resolve, 0); }); });
    const { container, rerender } = render(show(data));
    await settle();
    const [facts, payment] = container.querySelector('section').children;
    const code = container.querySelector('svg[role="img"]');
    const messages = [...container.querySelectorAll('p')].filter((node) => /buys? nothing|out of date|take your payment first/
        .test(node.textContent) && !payment.contains(node));
    const change = async (next) => {
        rerender(show(next));
        await settle();
    };
    return { container, facts, payment, code, messages, change };
}

const lines = (payment) => [...payment.children].map(({ tagName, textContent }) => (
    tagName.toLowerCase() === 'svg' ? 'QR' : textContent
));

const CHOICE = 'Address and amountAddress only';
const ONLY = 'This code holds the address only.';
const choice = () => screen.queryByRole('radiogroup', { name: 'What the QR code holds' });

const EXACT = [CHOICE, 'How to buy', 'Send exactly'];
const UNSURE = [ONLY, 'How to buy', 'Price'];
const CASES = [
    ['no message', () => detail(), {}, 0, EXACT],
    ['one message', () => detail({ left: '1' }), {}, 1, EXACT],
    ['three messages', () => detail({ left: '1', limits: LIMITED, expiration: today() }), {}, 3, UNSURE],
    ['five messages', () => detail({
        left: '1', limits: LIMITED, expiration: today(), status: 'cancelling',
    }), { blockTime: now() - (7 * 3600) }, 5, UNSURE],
];

afterEach(cleanup);

describe('the payment box of a dispenser', () => {
    it.each(CASES)('holds the same lines in the same order with %s', async (name, data, options, count, asks) => {
        const { payment, messages } = await open(data(), options);
        expect(messages).toHaveLength(count);
        expect(lines(payment)).toEqual(['QR', ...asks, '0.001 BTC', PAY]);
    });

    it('asks for no exact amount where an older dispenser may take the payment, and says so first', async () => {
        const older = [listed({ ...detail(), action_index: '9' })];
        const later = await open(detail(), { older });
        expect(lines(later.payment)).toEqual(['QR', ONLY, 'How to buy', 'Price', '0.001 BTC', PAY]);
        const note = [...later.container.querySelectorAll('p')].find((node) => /an older one may take your payment first/.test(node.textContent));
        expect(note.compareDocumentPosition(later.code) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(later.messages).toHaveLength(1);
    });

    it.each([
        ['coin', null, '0.001 BTC'],
        ['a token', 'PEPECASH', '0.001 PEPECASH'],
    ])('asks for no exact amount in %s where a list lets only some buyers in', async (name, tick, price) => {
        const { container, payment, code } = await open(detail({ get_tick: tick, limits: LIMITED }));
        expect(lines(payment)).toEqual(['QR', ONLY, 'How to buy', 'Price', price, PAY]);
        expect(container.textContent).not.toMatch(/send exactly/i);
        expect(drawnCode(code)).toEqual(codeOf(PAY));
        expect(code.querySelector('desc').textContent).toBe('Holds the address only.');
        expect(choice()).toBeNull();
    });

    it.each([['coin', null], ['a token', 'PEPECASH']])(
        'says before the code that not everyone may buy, with a price in %s',
        async (name, tick) => {
            const { container, payment, code } = await open(detail({ get_tick: tick, limits: LIMITED }));
            const warning = [...container.querySelectorAll('p')]
                .find((node) => node.textContent.startsWith('Not everyone may buy here.'));
            expect(payment.contains(warning)).toBe(false);
            expect(warning.compareDocumentPosition(code) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        },
    );

    it('shows no choice under the code where the price is in dollars', async () => {
        const dollars = await open(detail(DOLLARS));
        expect(lines(dollars.payment)).toEqual(['QR', ONLY, 'How to buy', 'Price', '5 USDabout 0.0001 BTC', PAY]);
        expect(dollars.messages.map(({ textContent }) => textContent))
            .toEqual(['The exact rate counts at the moment of payment. Less may buy nothing.']);
    });

    it.each([
        ['it is empty', () => detail({ status: 'empty', left: '0' }), {}, 'Not for saleThis dispenser is empty. A payment would buy nothing.'],
        ['it could not be checked', () => detail({ limits: null }), {}, 'Not for saleThis dispenser could not be checked. A payment may buy nothing.Try again'],
        ['the reads run', () => detail(), { list: () => new Promise(() => {}) }, 'Loading the payment details…'],
        ['a read failed', () => detail(), { list: () => Promise.reject(new Error('offline')) },
            'Could not load the payment details. Do not pay before this page shows how.Try again'],
    ])('keeps its heading and says why there is nothing to pay to when %s', async (name, data, options, reason) => {
        const { container, payment, code, messages } = await open(data(), options);
        expect(lines(payment)).toEqual(['How to buy', reason]);
        expect(code).toBeNull();
        expect(choice()).toBeNull();
        expect(messages).toHaveLength(0);
        expectOnlyNamed(PAY);
        expect(container.textContent).not.toMatch(/0\.001 BTC|send exactly/i);
    });
});

describe('the QR code of a dispenser', () => {
    it.each([
        ['BTC', 'bitcoin', '0.00000546', '0.00000546 BTC', '0.00000546'],
        ['BTC', 'bitcoin', '0.12345678', '0.12345678 BTC', '0.12345678'],
        ['BTC', 'bitcoin', '0.00100000', '0.001 BTC', '0.001'],
        ['LTC', 'litecoin', '3', '3 LTC', '3'],
        ['DOGE', 'dogecoin', '12500.50000000', '12,500.5 DOGE', '12500.5'],
        ['TDOGE', 'dogecoin', '100', '100 DOGE', '100'],
    ])('holds the address and the shown amount on %s (%s: %s)', async (coin, scheme, price, shown, amount) => {
        const data = detail({ get_amount: price, get_coin: shown.split(' ')[1] });
        const { code, payment } = await open(data, { coin });
        expect(lines(payment).slice(3, 5)).toEqual(['Send exactly', shown]);
        expect(drawnCode(code)).toEqual(codeOf(`${scheme}:${PAY}?amount=${amount}`));
        expect(code.querySelector('desc').textContent).toBe('Holds the address and the amount.');
    });

    it('holds the address only after the visitor says so, by mouse and by keyboard', async () => {
        const { container } = await open(detail());
        const drawn = () => drawnCode(container.querySelector('svg[role="img"]'));
        const [both, address] = screen.getAllByRole('radio');
        const checked = () => [both, address].map((node) => node.getAttribute('aria-checked'));
        expect(checked()).toEqual(['true', 'false']);
        fireEvent.click(address);
        expect(checked()).toEqual(['false', 'true']);
        expect(drawn()).toEqual(codeOf(PAY));
        expect(container.querySelector('desc').textContent).toBe('Holds the address only.');
        fireEvent.keyDown(address, { key: 'ArrowLeft' });
        expect(document.activeElement).toBe(both);
        expect(checked()).toEqual(['true', 'false']);
        expect(drawn()).toEqual(codeOf(`bitcoin:${PAY}?amount=0.001`));
    });

    it('changes together with the shown amount', async () => {
        const { container, payment, change } = await open(detail());
        await change(detail({ get_amount: '0.00000546' }));
        expect(lines(payment)[4]).toBe('0.00000546 BTC');
        expect(drawnCode(container.querySelector('svg[role="img"]')))
            .toEqual(codeOf(`bitcoin:${PAY}?amount=0.00000546`));
    });

    it.each([
        ['the price is in dollars', DOLLARS, {}],
        ['the price comes from an oracle', { ...DOLLARS, oracle_address: OWNER }, {}],
        ['a stored coin amount stands beside a dollar price', { ...DOLLARS, get_amount: '0.5' }, {}],
        ['the price is in a token', { get_tick: 'PEPECASH', get_amount: '5' }, {}],
    ])('holds the address only and offers no choice when %s', async (name, price, options) => {
        const { code } = await open(detail(price), options);
        expect(drawnCode(code)).toEqual(codeOf(PAY));
        expect(choice()).toBeNull();
        expect(screen.queryAllByRole('radio')).toHaveLength(0);
    });
});

describe('the messages of a dispenser', () => {
    it.each(CASES.slice(1))('stand under the facts and before the payment box with %s', async (name, data, options) => {
        const { facts, payment, code, messages } = await open(data(), options);
        const last = facts.lastElementChild;
        for (const message of messages) {
            expect(last.contains(message)).toBe(true);
            expect(payment.contains(message)).toBe(false);
            expect(message.compareDocumentPosition(code) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        }
        expect(last.previousElementSibling.textContent).toMatch(/^Opened block/);
        expect(/many/.test(last.className)).toBe(messages.length > 3);
    });

    it('leave no empty box behind when there are none', async () => {
        const { facts } = await open(detail());
        expect(facts.lastElementChild.textContent).toMatch(/^Opened block/);
    });
});

describe('a very long token name', () => {
    it('stays whole in the line under the heading', async () => {
        const name = 'LONGNAME.'.repeat(27);
        const { facts } = await open(detail({ give_tick: name }));
        expect(screen.getByText(`1 ${name} per purchase`)).toBeTruthy();
        expect(facts.querySelector('[class*="longName"]')).not.toBeNull();
        cleanup();
        expect((await open(detail())).facts.querySelector('[class*="longName"]')).toBeNull();
    });
});

describe('the boxes of a dispenser', () => {
    it('stand side by side from 1024 pixels on and below each other under that', () => {
        const css = readFileSync('web/src/templates/details/dispenserHeader.module.css', 'utf8');
        const [wide, narrow] = css.split('@media (max-width: 1023px) {');
        expect(wide).toMatch(/\.ticket \{[^}]*grid-template-columns: minmax\(0, 3fr\) minmax\(21\.25rem, 1fr\);/);
        expect(narrow.split('@media')[0])
            .toMatch(/\.ticket \{[^}]*min-height: 0;[^}]*grid-template-columns: minmax\(0, 1fr\);/);
    });
});

describe('the colors of the QR code', () => {
    it('stay dark on light in every theme', () => {
        const css = readFileSync('web/src/dispenser/paymentQr.module.css', 'utf8');
        expect(css).toMatch(/\.background \{\s*fill: white;/);
        expect(css).toMatch(/\.qr path \{\s*fill: black;/);
    });
});
