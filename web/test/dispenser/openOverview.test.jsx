// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ShopPage } from '../../src/pages/shop/ShopPage.jsx';
import { DispenserHeader } from '../../src/templates/details/DispenserHeader.jsx';
import { codeOf, drawnCode } from './drawnCode.js';
import { pickCurrency, sendMenu } from './currencyPick.js';
import { withOffers } from './offerAnswers.js';
import { expectOnlyNamed, expectUnsure } from './paymentPlace.js';

const COIN = 'BTC';
const PAY = 'bc1q2ketcccek4x636xuq27ywexk4sy0e2mg0npv7t';
const FREE = Object.freeze({ blocked_by: null, changing: false, buyers: [] });
const LIMITED = Object.freeze({ ...FREE, buyers: ['dispenser'] });
const DOLLARS = Object.freeze({ fiat_amount: '5.00', fiat_code: 'USD', get_amount: '0' });
const TOKEN = Object.freeze({ action_index: '102', get_tick: 'PEPECASH', get_amount: '5' });
const OLD = 'The last check is more than three minutes old. Check again before you pay.';
const ADDRESS_ONLY = 'This code holds the address only.';
const MINUTE = 60000;
const now = () => Math.floor(Date.now() / 1000);

function terms(overrides) {
    return {
        action: 'DISPENSER', action_index: '100', block_index: '982564', status: 'valid', source: 'owner',
        give_tick: 'XCHAIN', give_coin: 'BTC', give_amount: '1', give_escrow: '10', give_ownership: 0,
        get_coin: 'BTC', get_tick: null, get_amount: '0.001', fiat_amount: null, fiat_code: null,
        oracle_address: null, price_stale: false, ...overrides,
    };
}

function row({ status = 'open', left = '10', limits = FREE, expiration = now() + 1e6, ...rest } = {}) {
    return terms({
        address: PAY, current_status: status, escrow_remaining: left, current_expiration: expiration,
        payment_limits: limits, ...rest,
    });
}

function detail(overrides = {}) {
    return terms({
        get_address: PAY,
        state: { status: 'open', give_remaining: '10', expiration: now() + 1e6, payment_limits: FREE },
        ...overrides,
    });
}

// Answers from `state`, which a test may change while the page stays open.
function serve(rows) {
    const state = { rows, fails: false };
    const answer = (body) => (state.fails ? Promise.reject(new Error('offline')) : Promise.resolve(body));
    state.client = {
        read: vi.fn(withOffers((endpoint) => answer({
            addressDispensers: { data: state.rows, total: state.rows.length }, token: { info: { decimals: 18 } },
        }[endpoint] ?? { data: [], total: 0 }))),
        readNetwork: vi.fn(() => answer({ coin: { price: { usd: '50000' } }, network: { time: now() } })),
    };
    return state;
}

const settle = () => act(async () => { for (let turn = 0; turn < 10; turn += 1) await Promise.resolve(); });
const code = () => document.querySelector('svg[role="img"]');
const text = () => document.body.textContent;
const field = () => screen.getByRole('textbox', { name: 'Amount to send' });
const send = (value) => fireEvent.change(field(), { target: { value } });
const pick = (name) => fireEvent.click(screen.getByRole('radio', { name }));

async function pass(milliseconds) {
    for (let left = milliseconds; left > 0; left -= 10000) {
        act(() => { vi.advanceTimersByTime(Math.min(left, 10000)); });
        await settle();
    }
}

async function openShop(rows) {
    const state = serve(rows);
    render(<ShopPage coin={COIN} id={PAY} client={state.client} />);
    await settle();
    return state;
}

async function openDispenser(data, rows) {
    const state = serve(rows);
    render(<DispenserHeader data={data} coin={COIN} client={state.client} />);
    await settle();
    return state;
}

function expectNothingToPay() {
    expect(code()).toBeNull();
    expectOnlyNamed(PAY);
    expect(text()).not.toMatch(/0\.001 BTC|5 PEPECASH|purchases? for|Send exactly/);
}

function expectBeforeCode(words) {
    const warning = [...document.querySelectorAll('p')].find((node) => node.textContent === words);
    expect(warning, words).toBeTruthy();
    expect(warning.compareDocumentPosition(code()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
}

beforeEach(() => { vi.useFakeTimers(); });

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe('what a visitor typed and chose on the overview', () => {
    const ROWS = () => [row(), row(TOKEN)];

    it('outlives an old answer and the check after it', async () => {
        const state = await openShop(ROWS());
        pickCurrency('PEPECASH');
        await settle();
        send('15');
        state.fails = true;
        await pass(3.5 * MINUTE);
        expectNothingToPay();
        expect(text()).toContain(OLD);
        expect(field().value).toBe('15');
        state.fails = false;
        fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
        expectNothingToPay();
        expect(field().value).toBe('15');
        await settle();
        expect(field().value).toBe('15');
        expect(sendMenu().textContent).toBe('PEPECASH');
        expect(text()).toContain('3 purchases for 15 PEPECASH');
        expect(drawnCode(code())).toEqual(codeOf(PAY));
    });

    it('outlives a minute in which nothing here is for sale', async () => {
        const state = await openShop(ROWS());
        send('0.003');
        state.rows = [];
        await pass(MINUTE);
        expectNothingToPay();
        state.rows = ROWS();
        await pass(MINUTE);
        expect(field().value).toBe('0.003');
        expect(drawnCode(code())).toEqual(codeOf(`bitcoin:${PAY}?amount=0.003`));
    });

    it('stays while its result follows the newest list', async () => {
        const state = await openShop(ROWS());
        send('0.003');
        state.rows = [row({ left: '2' }), row(TOKEN)];
        await pass(MINUTE);
        expect(field().value).toBe('0.003');
        expect(text()).toContain('2 purchases for 0.002 BTC');
        expect(text()).toContain('0.001 BTC of it buys nothing more and is not returned.');
    });

    it('never counts as another currency', async () => {
        const state = await openShop(ROWS());
        pickCurrency('PEPECASH');
        await settle();
        send('15');
        state.rows = [row()];
        await pass(MINUTE);
        expect(text()).toContain('No dispenser at this address takes PEPECASH now.');
        expect(field().value).toBe('0.001');
        expect(drawnCode(code())).toEqual(codeOf(`bitcoin:${PAY}?amount=0.001`));
        state.rows = ROWS();
        await pass(MINUTE);
        expect(text()).not.toContain('No dispenser at this address takes');
        expect(field().value).toBe('15');
    });

    it('starts anew at another address', async () => {
        const client = serve(ROWS()).client;
        const view = render(<ShopPage coin={COIN} id={PAY} client={client} />);
        await settle();
        send('0.003');
        view.rerender(<ShopPage coin={COIN} id={PAY.toUpperCase()} client={client} />);
        await settle();
        expect(field().value).toBe('0.001');
    });

    it('takes no more digits than an amount can have', async () => {
        await openShop(ROWS());
        expect(field().maxLength).toBe(29);
        send('9'.repeat(10000));
        expect(field().value).toBe('9'.repeat(29));
        expect(drawnCode(code())).toEqual(codeOf(PAY));
        pickCurrency('PEPECASH');
        await settle();
        expect(field().maxLength).toBe(39);
    });
});

describe('the code on both pages', () => {
    const PAGES = [
        ['the dispenser page', (over) => openDispenser(detail(over), [row(over)])],
        ['the overview', (over) => openShop([row(over)])],
    ];

    it.each(PAGES)('keeps the choice under it over an old answer on %s', async (name, open) => {
        const state = await open({});
        pick('Address only');
        state.fails = true;
        await pass(3.5 * MINUTE);
        expectNothingToPay();
        expect(text()).toContain(OLD);
        state.fails = false;
        await pass(MINUTE);
        expect(drawnCode(code())).toEqual(codeOf(PAY));
        expect(screen.getByRole('radio', { name: 'Address only' }).getAttribute('aria-checked')).toBe('true');
    });

    it.each([['with an amount', {}], ['without one', { get_tick: 'PEPECASH', get_amount: '5' }]])(
        'is drawn and described the same %s', async (name, over) => {
            const drawn = [];
            for (const [, open] of PAGES) {
                await open(over);
                const choice = code().nextElementSibling;
                drawn.push([code().outerHTML, choice.outerHTML].join('').replace(/(?:id|aria-describedby)="[^"]*"/g, ''));
                expect(choice.textContent === ADDRESS_ONLY).toBe(Boolean(over.get_tick));
                expect(screen.getAllByRole('button', { name: 'Copy address' })).toHaveLength(1);
                cleanup();
            }
            expect(drawn[1]).toBe(drawn[0]);
        },
    );
});

describe('a loss the overview knows of', () => {
    const CLOSES = (index) => `Dispenser #${index} is closing. A payment confirmed after it closes buys nothing there.`;
    const closing = (over) => row({ action_index: '101', status: 'cancelling', ...over });

    it('is told before the code when the payment buys there', async () => {
        await openShop([row(), closing()]);
        expect(text()).not.toContain(CLOSES(101));
        send('0.011');
        expectBeforeCode(CLOSES(101));
    });

    it('is told before the code for a dispenser for some buyers only', async () => {
        await openShop([closing({ limits: LIMITED })]);
        expect(field().value).toBe('0.001');
        expectBeforeCode(CLOSES(101));
        expect(document.querySelector('[aria-label="What the payment buys"]').textContent).toContain('is not returned.');
        send('0.5');
        expectBeforeCode(CLOSES(101));
    });

    it('is told before the code for a dispenser priced in dollars', async () => {
        await openShop([closing(DOLLARS)]);
        for (const [amount, words] of [['', /^This page cannot say for sure what a payment buys here/], ['0.5', undefined]]) {
            send(amount);
            expectUnsure(PAY, words);
            expectBeforeCode(CLOSES(101));
            expect(document.querySelector('[aria-label="What the payment buys"]').textContent).toContain('is not returned.');
        }
    });

    it('goes away together with the payment', async () => {
        const state = await openShop([closing()]);
        expectBeforeCode(CLOSES(101));
        state.fails = true;
        await pass(3.5 * MINUTE);
        expectNothingToPay();
        expect(text()).not.toContain('is closing');
    });
});

describe('a code in view on the overview', () => {
    it('stays in place when a new answer adds a warning, and not when the visitor types', async () => {
        const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
        vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => {
            const top = 200 + (text().includes('is closing') ? 60 : 0) + (text().includes('not returned') ? 30 : 0);
            return { top, bottom: top + 258 };
        });
        const state = await openShop([row()]);
        send('0.0015');
        expect(text()).toContain('not returned');
        expect(scrollBy).not.toHaveBeenCalled();
        state.rows = [row({ status: 'cancelling' })];
        await pass(MINUTE);
        expect(scrollBy.mock.calls).toEqual([[{ top: 60, behavior: 'instant' }]]);
    });
});
