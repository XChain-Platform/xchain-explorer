// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PaymentQr } from '../../src/dispenser/PaymentQr.jsx';
import { ShopPage } from '../../src/pages/shop/ShopPage.jsx';
import { DispenserHeader } from '../../src/templates/details/DispenserHeader.jsx';
import { codeOf, drawnCode } from './drawnCode.js';
import { withOffers } from './offerAnswers.js';
import { expectOnlyNamed } from './paymentPlace.js';

const COIN = 'BTC';
const OWNER = 'bc1q54485h9ntcnv6euhtvrz5ffk3082wkez3ax7xa';
const PAY = 'bc1q2ketcccek4x636xuq27ywexk4sy0e2mg0npv7t';
const FREE = Object.freeze({ blocked_by: null, changing: false, buyers: [] });
const LIMITED = Object.freeze({ ...FREE, buyers: ['dispenser'] });
const DOLLARS = Object.freeze({ fiat_amount: '5.00', fiat_code: 'USD', get_amount: '0' });
const RATE = 'The exact rate counts at the moment of payment. Less may buy nothing.';
const UNCHECKED = 'This dispenser could not be checked. A payment may buy nothing.';
const OLD = 'The last check is more than three minutes old. Check again before you pay.';
const MINUTE = 60000;
const now = () => Math.floor(Date.now() / 1000);

function terms(overrides = {}) {
    return {
        action: 'DISPENSER', action_index: '100', block_index: '982564', status: 'valid', source: OWNER,
        give_tick: 'XCHAIN', give_coin: 'BTC', give_amount: '1', give_escrow: '10', give_ownership: 0,
        get_coin: 'BTC', get_tick: null, get_amount: '0.001', fiat_amount: null, fiat_code: null,
        oracle_address: null, price_stale: false, ...overrides,
    };
}

// The same dispenser as its own page and as the newer list of its address serve it.
function detail({ status = 'open', left = '10', expiration = now() + 1e6, limits = FREE, ...rest } = {}) {
    return terms({
        get_address: PAY, state: { status, give_remaining: left, expiration, payment_limits: limits }, ...rest,
    });
}

function row({ status = 'open', left = '10', expiration = now() + 1e6, limits = FREE, ...rest } = {}) {
    return terms({
        address: PAY, current_status: status, escrow_remaining: left, current_expiration: expiration,
        payment_limits: limits, ...rest,
    });
}

// Answers from `state`, which a test may change while the page stays open.
function serve(rows = [row()]) {
    const state = { rows, total: null, pending: 0, usd: '50000', fails: () => false };
    const answer = (name, body) => (
        state.fails(name) ? Promise.reject(new Error('offline')) : Promise.resolve(body)
    );
    state.client = {
        read: vi.fn(withOffers((endpoint) => answer(endpoint, endpoint === 'addressDispensers'
            ? { data: state.rows, total: state.total ?? state.rows.length }
            : { data: [], total: state.pending }))),
        readNetwork: vi.fn(() => answer('network', {
            coin: { price: { usd: state.usd } }, network: { time: now() },
        })),
    };
    state.requests = () => state.client.read.mock.calls.length + state.client.readNetwork.mock.calls.length;
    return state;
}

const settle = () => act(async () => { for (let turn = 0; turn < 10; turn += 1) await Promise.resolve(); });
const code = () => document.querySelector('svg[role="img"]');
const text = () => document.body.textContent;

async function pass(milliseconds) {
    for (let left = milliseconds; left > 0; left -= 10000) {
        act(() => { vi.advanceTimersByTime(Math.min(left, 10000)); });
        await settle();
    }
}

function show(hidden) {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(hidden ? 'hidden' : 'visible');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
}

async function openPage(data, state, onReload) {
    render(<DispenserHeader data={data} coin={COIN} client={state.client} onReload={onReload} />);
    await settle();
    return state;
}

async function openShop(state) {
    render(<ShopPage coin={COIN} id={PAY} client={state.client} />);
    await settle();
    return state;
}

function expectNothingToPay() {
    expect(code()).toBeNull();
    expect(text()).not.toMatch(/send exactly/i);
    expectOnlyNamed(PAY);
    expect(text()).not.toMatch(/0\.001 BTC/);
}

function expectBeforePayment(words) {
    const warning = [...document.querySelectorAll('p')].find((node) => node.textContent === words);
    expect(warning, words).toBeTruthy();
    const [facts, payment] = document.querySelector('section').children;
    expect(facts.contains(warning)).toBe(true);
    expect(payment.textContent).not.toContain(words);
}

beforeEach(() => { vi.useFakeTimers(); });

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe('a dispenser and the newer list of its address', () => {
    it.each([
        ['does not hold it', () => [], UNCHECKED],
        ['holds only another one', () => [row({ action_index: '101' })], UNCHECKED],
        ['names another payment address', () => [row({ address: OWNER })], UNCHECKED],
        ['names another price', () => [row({ get_amount: '0.002' })], UNCHECKED],
        ['says it is empty', () => [row({ status: 'empty', left: '0' })], 'This dispenser is empty.'],
        ['says nothing is left', () => [row({ left: '0' })], 'This dispenser is empty.'],
        ['says it is cancelled', () => [row({ status: 'cancelled' })], 'This dispenser is cancelled.'],
        ['says it expires soon', () => [row({ expiration: now() + 600 })], 'This dispenser expires within the hour.'],
        ['does not say when it expires', () => [row({ current_expiration: undefined })], UNCHECKED],
        ['does not say who may buy', () => [row({ limits: null })], UNCHECKED],
        ['says that nobody may buy', () => [row({ limits: { ...LIMITED, blocked_by: 'dispenser' } })], 'so nobody can buy.'],
        ['has no price for it now', () => [row({ price_stale: true })], 'This dispenser has no current price.'],
    ])('show nothing to pay when the list %s', async (name, rows, reason) => {
        await openPage(detail(), serve(rows()));
        expectNothingToPay();
        expect(text()).toContain(reason);
        expect(text()).toMatch(/A payment (?:may|would) buy nothing\./);
    });

    it('show nothing to pay when only the list says it can be bought', async () => {
        await openPage(detail({ limits: { ...FREE, changing: true } }), serve());
        expectNothingToPay();
        expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    });

    it('show nothing to pay when the list is too long to hold it', async () => {
        const state = serve([row({ action_index: '5' })]);
        state.total = 101;
        await openPage(detail(), state);
        expectNothingToPay();
        expect(text()).toContain('This address has more than 100 open dispensers. Only the oldest 100 are checked here '
            + 'and this one is newer, so this page does not show how to pay it.');
        expect(text()).not.toMatch(/buy nothing|Not for sale|could not/);
        expect(screen.queryAllByRole('button')).toEqual([]);
        expect(screen.queryByRole('link', { name: /See (?:everything|what)/ })).toBeNull();
        expect(screen.getByRole('link', { name: 'View transaction' })).toBeTruthy();
        cleanup();
        await openPage(detail({ action_index: '3' }), state);
        expectNothingToPay();
        expect(text()).toContain(UNCHECKED);
        expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
        cleanup();
        await openPage(detail({ status: 'empty', left: '0' }), state);
        expect(text()).toContain('This dispenser is empty. A payment would buy nothing.');
    });

    it('accept the same price written with more zeros', async () => {
        await openPage(detail(), serve([row({ get_amount: '0.00100000' })]));
        expect(drawnCode(code())).toEqual(codeOf(`bitcoin:${PAY}?amount=0.001`));
    });

    it.each([['10', '3'], ['3', '10']])('count the fewer of %s and %s purchases', async (older, newer) => {
        await openPage(detail({ left: older }), serve([row({ left: newer })]));
        expect(code()).not.toBeNull();
        expect(text()).toContain('3 of 10 left');
        expect(text()).toContain('3 purchases left');
        expectBeforePayment('Only 3 purchases are left. Somebody else may be faster, and your payment may then buy nothing.');
    });

    it('take the warnings from either answer', async () => {
        await openPage(detail(), serve([row({
            limits: LIMITED, status: 'cancelling', expiration: now() + (5 * 3600) + 60,
        })]));
        expect(code()).not.toBeNull();
        expectBeforePayment('Not everyone may buy here. A list of this dispenser decides who. '
            + 'If your address is not allowed, your payment buys nothing and is not returned.');
        expectBeforePayment('This dispenser is closing. A payment confirmed after it closes buys nothing.');
        expectBeforePayment('This dispenser expires in about 5 hours. A payment confirmed after that buys nothing.');
        cleanup();
        await openPage(detail({ status: 'cancelling', limits: LIMITED, expiration: now() + (5 * 3600) + 60 }), serve());
        expect(code()).not.toBeNull();
        expect(text()).toContain('Not everyone may buy here. A list of this dispenser decides who.');
        expect(text()).toContain('This dispenser is closing.');
        expect(text()).toContain('This dispenser expires in about 5 hours.');
    });
});

describe('the warning beside a price in dollars', () => {
    it.each([['50000', RATE], [null, `Paid in BTC. ${RATE}`]])(
        'stands under the details with a rate of %s and adds nothing above the code',
        async (usd, words) => {
            const state = serve([row(DOLLARS)]);
            state.usd = usd;
            await openPage(detail(DOLLARS), state);
            expectBeforePayment(words);
            expect(code().parentElement.firstElementChild).toBe(code());
        },
    );

    it('goes away together with the payment', async () => {
        await openPage(detail(DOLLARS), serve([]));
        expectNothingToPay();
        expect(text()).not.toContain('exact rate');
    });
});

describe('an open page', () => {
    // The overview also reads what is accepted and its list, in a round of its own.
    const PAGES = [
        ['the dispenser page', (state) => openPage(detail(), state), 3],
        ['the overview', (state) => openShop(state), 5],
    ];

    describe.each(PAGES)('of %s', (name, open, each) => {
        it('reads the same few answers a minute and keeps the very same code', async () => {
            const state = await open(serve());
            const before = code();
            const html = document.body.innerHTML;
            expect(before).not.toBeNull();
            expect(state.requests()).toBe(each);
            const seen = new Set();
            const observer = new MutationObserver((changes) => changes.forEach(({ target }) => seen.add(target)));
            observer.observe(document.body, { childList: true, subtree: true, characterData: true });
            await pass(10 * MINUTE);
            observer.disconnect();
            expect(state.requests()).toBe(11 * each);
            expect(code()).toBe(before);
            expect(document.body.innerHTML).toBe(html);
            expect(seen.size).toBe(0);
        });

        it('takes the payment away with the first answer that sells nothing', async () => {
            const state = await open(serve());
            state.rows = [];
            await pass(MINUTE);
            expectNothingToPay();
        });

        it('believes a new list although another read fails', async () => {
            const state = await open(serve());
            state.rows = [row({ status: 'empty', left: '0' })];
            state.fails = (read) => read === 'addressMempool';
            await pass(MINUTE);
            expectNothingToPay();
        });

        it.each(['addressDispensers', 'addressMempool', 'network'])(
            'keeps the payment for three minutes without %s and no longer', async (failing) => {
                const state = await open(serve());
                const before = code();
                state.fails = (read) => read === failing;
                await pass(2 * MINUTE);
                expect(code()).toBe(before);
                await pass(1.5 * MINUTE);
                expectNothingToPay();
                state.fails = () => false;
                await pass(MINUTE);
                expect(code()).not.toBeNull();
            },
        );

        it('asks nothing while hidden and at once when it is seen again', async () => {
            const state = await open(serve());
            show(true);
            await pass(10 * MINUTE);
            expect(state.requests()).toBe(each);
            show(false);
            expectNothingToPay();
            expect(text()).toMatch(/Loading the /);
            await settle();
            expect(state.requests()).toBe(2 * each);
            expect(code()).not.toBeNull();
            await pass(MINUTE);
            expect(state.requests()).toBe(3 * each);
        });

        it('does not ask more for a visitor who changes tabs all the time', async () => {
            const state = await open(serve());
            for (let turn = 0; turn < 60; turn += 1) {
                show(true);
                show(false);
                await pass(1000);
            }
            expect(state.requests()).toBeLessThanOrEqual(19);
        });

        it('stops asking when it is left', async () => {
            const state = await open(serve());
            cleanup();
            await pass(5 * MINUTE);
            show(true);
            show(false);
            expect(state.requests()).toBe(each);
        });
    });

    it('says calmly that the check is old and checks again on request', async () => {
        const onReload = vi.fn();
        const state = await openPage(detail(), serve(), onReload);
        state.fails = () => true;
        await pass(3.5 * MINUTE);
        expectNothingToPay();
        expect(text()).toContain(OLD);
        expect(text()).not.toMatch(/Loading|Could not load/);
        state.fails = () => false;
        fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
        await settle();
        expect(onReload).toHaveBeenCalledTimes(1);
        expect(code()).not.toBeNull();
        expect(text()).not.toContain(OLD);
    });

    it('offers the way to check again when a read never ends', async () => {
        const state = await openPage(detail(), serve());
        state.client.read.mockImplementation(() => new Promise(() => {}));
        show(true);
        await pass(4 * MINUTE);
        show(false);
        await pass(MINUTE);
        expectNothingToPay();
        expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy();
    });

    it('shows a new warning and the fewer purchases without drawing the code again', async () => {
        const state = await openPage(detail(), serve());
        const before = code();
        state.rows = [row({ left: '2', limits: LIMITED })];
        await pass(MINUTE);
        expect(code()).toBe(before);
        expect(text()).toContain('2 purchases left');
        expect(text()).toContain('Not everyone may buy here.');
    });

    it.each([
        ['in view', 200, [[{ top: 163, behavior: 'instant' }]]], ['out of view', 5000, []],
    ])('moves the page with a code that is %s when a warning appears above it', async (name, start, moves) => {
        const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
        vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => {
            const top = start + (text().includes('Not everyone may buy here.') ? 163 : 0);
            return { top, bottom: top + 258 };
        });
        const state = await openPage(detail(), serve());
        await pass(MINUTE);
        expect(scrollBy).not.toHaveBeenCalled();
        state.rows = [row({ limits: LIMITED })];
        await pass(2 * MINUTE);
        expect(scrollBy.mock.calls).toEqual(moves);
    });

    it('recovers alone when the first reads fail', async () => {
        const state = serve();
        state.fails = () => true;
        await openPage(detail(), state);
        expect(text()).toContain('Could not load the payment details.');
        state.fails = () => false;
        await pass(MINUTE);
        expect(code()).not.toBeNull();
    });
});

describe('a code that cannot be drawn', () => {
    it('leaves the overview standing after a very long amount', async () => {
        await openShop(serve());
        for (const amount of ['9'.repeat(10000), `1${'0'.repeat(200)}`]) {
            fireEvent.change(screen.getByRole('textbox'), { target: { value: amount } });
            expect(drawnCode(code())).toEqual(codeOf(PAY));
        }
        fireEvent.change(screen.getByRole('textbox'), { target: { value: `0.${'1'.repeat(10000)}` } });
        expect(drawnCode(code())).toEqual(codeOf(PAY));
        fireEvent.change(screen.getByRole('textbox'), { target: { value: '0.002' } });
        expect(drawnCode(code())).toEqual(codeOf(`bitcoin:${PAY}?amount=0.002`));
    });

    it('says so in its place', () => {
        render(<PaymentQr coin={COIN} address={'a'.repeat(5000)} choice={['amount', () => {}]} />);
        expect(code()).toBeNull();
        expect(text()).toContain('The QR code cannot be drawn here. Use the address as text.');
    });
});
