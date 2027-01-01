// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { standing } from '../../src/dispenser/dispenser.js';
import { ShopPage } from '../../src/pages/shop/ShopPage.jsx';
import { DispenserHeader } from '../../src/templates/details/DispenserHeader.jsx';
import { codeOf, drawnCode } from './drawnCode.js';
import { pickCurrency } from './currencyPick.js';
import { withOffers } from './offerAnswers.js';
import { expectOnlyNamed } from './paymentPlace.js';

const COIN = 'BTC';
const PAY = 'bc1q2ketcccek4x636xuq27ywexk4sy0e2mg0npv7t';
const FREE = Object.freeze({ blocked_by: null, changing: false, buyers: [] });
const TOKEN = Object.freeze({ get_tick: 'PAY', get_amount: '2' });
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

const row = ({ limits = FREE, ...rest } = {}) => terms({
    address: PAY, current_status: 'open', escrow_remaining: '10', current_expiration: now() + 1e6,
    payment_limits: limits, ...rest,
});
const detail = ({ limits = FREE, ...rest } = {}) => terms({
    get_address: PAY, state: { status: 'open', give_remaining: '10', expiration: now() + 1e6, payment_limits: limits }, ...rest,
});

// Answers from `state.answers`, which a test may change, and counts the reads still under way.
// An answer of 'hang' never comes; only its signal ends the read.
function serve(rows = [row()], token = { info: { decimals: 8 } }) {
    const state = {
        under: 0, most: 0, calls: [],
        answers: {
            addressDispensers: { data: rows, total: rows.length },
            addressMempool: { data: [], total: 0 },
            network: { coin: { price: { usd: '50000' } }, network: { time: now() } },
            token,
        },
    };
    const start = (name, signal, params) => new Promise((resolve, reject) => {
        const answer = state.answers[name];
        state.calls.push([name, params]);
        state.under += 1;
        state.most = Math.max(state.most, state.under);
        const end = (finish, value) => { state.under -= 1; finish(value); };
        if (answer === 'hang') signal?.addEventListener('abort', () => end(reject, signal.reason), { once: true });
        else if (answer === 'fail') end(reject, new Error('offline'));
        else end(resolve, name === 'network' ? { ...answer, network: { time: now() } } : answer);
    });
    state.client = {
        read: vi.fn(withOffers((name, params, { signal } = {}) => start(name, signal, params))),
        readNetwork: vi.fn((coin, { signal } = {}) => start('network', signal, coin)),
    };
    state.count = (name) => state.calls.filter(([called]) => called === name).length;
    return state;
}

const settle = () => act(async () => { for (let turn = 0; turn < 10; turn += 1) await Promise.resolve(); });
const code = () => document.querySelector('svg[role="img"]');
const text = () => document.body.textContent;
const field = () => screen.getByRole('textbox', { name: 'Amount to send' });
const send = (value) => fireEvent.change(field(), { target: { value } });
const pick = async (name) => { pickCurrency(name); await settle(); };

async function pass(milliseconds) {
    for (let left = milliseconds; left > 0; left -= 5000) {
        act(() => { vi.advanceTimersByTime(Math.min(left, 5000)); });
        await settle();
    }
}

async function openShop(state) {
    const view = render(<ShopPage coin={COIN} id={PAY} client={state.client} />);
    await settle();
    return view;
}

async function openDispenser(state, data = detail()) {
    const view = render(<DispenserHeader data={data} coin={COIN} client={state.client} />);
    await settle();
    return view;
}

function expectNothingToPay() {
    expect(code()).toBeNull();
    expectOnlyNamed(PAY);
}

beforeEach(() => { vi.useFakeTimers(); });

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe.each([
    ['the dispenser page', (state) => openDispenser(state)],
    ['the overview', (state) => openShop(state)],
])('the reads of %s', (name, open) => {
    const CLOSING = [
        ['holds no dispenser', () => []],
        ['says it is empty', () => [row({ current_status: 'empty', escrow_remaining: '0' })]],
        ['says it is cancelled', () => [row({ current_status: 'cancelled' })]],
        ['says that nobody may buy', () => [row({ limits: { ...FREE, blocked_by: 'dispenser', buyers: ['dispenser'] } })]],
    ];

    it.each(CLOSING)('take the payment away at once when the list %s and the others hang', async (why, rows) => {
        const state = serve();
        await open(state);
        expect(code()).not.toBeNull();
        state.answers.addressDispensers = { data: rows(), total: rows().length };
        state.answers.addressMempool = 'hang';
        state.answers.network = 'hang';
        await pass(MINUTE);
        expect(state.under).toBe(2);
        expectNothingToPay();
    });

    it.each(CLOSING)('say so before the first answers of the others when the list %s', async (why, rows) => {
        const state = serve(rows());
        state.answers.addressMempool = 'hang';
        state.answers.network = 'hang';
        await open(state);
        expectNothingToPay();
        expect(text()).not.toMatch(/Loading the |Could not load/);
    });

    it('name a new limit at once although the others hang', async () => {
        const state = serve();
        await open(state);
        state.answers.addressDispensers = { data: [row({ limits: { ...FREE, buyers: ['dispenser'] } })], total: 1 };
        state.answers.addressMempool = 'hang';
        state.answers.network = 'hang';
        await pass(MINUTE);
        expect(text()).toMatch(/Not everyone may buy here|sells only to some addresses/);
        expect(drawnCode(code())).toEqual(codeOf(PAY));
        expect(text()).not.toMatch(/send exactly/i);
    });

    it.each(['addressDispensers', 'addressMempool', 'network'])('show no payment while only %s is missing', async (missing) => {
        const state = serve();
        state.answers[missing] = 'hang';
        await open(state);
        expectNothingToPay();
        expect(text()).toMatch(/Loading the /);
        expect(text()).not.toContain('Could not load');
        await pass(25000);
        expectNothingToPay();
        expect(text()).toContain('Could not load');
        expect(state.under).toBe(0);
    });

    it('never run more than one round at the same time', async () => {
        const state = serve();
        Object.assign(state.answers, { addressDispensers: 'hang', addressMempool: 'hang', network: 'hang' });
        const view = await open(state);
        await pass(10 * MINUTE);
        // Without knowing what is accepted the overview asks only for that again.
        expect(state.calls.length).toBe(name === 'the overview' ? 11 : 33);
        expect(state.most).toBe(name === 'the overview' ? 1 : 3);
        expect(state.under).toBe(state.most);
        view.unmount();
        await settle();
        expect(state.under).toBe(0);
    });

    it('end at their deadline and leave the rest of the minute free', async () => {
        const state = serve();
        await open(state);
        state.answers.addressMempool = 'hang';
        await pass(MINUTE);
        expect(state.under).toBe(1);
        await pass(20000);
        expect(state.under).toBe(0);
        expect(code()).not.toBeNull();
    });

    it('never count an answer that comes after the deadline', async () => {
        const state = serve();
        let answer;
        state.client.read.mockImplementation((endpoint) => (endpoint === 'addressDispensers'
            ? new Promise((resolve) => { answer = resolve; }) : Promise.resolve({ data: [], total: 0 })));
        await open(state);
        await pass(25000);
        answer({ data: [row()], total: 1 });
        await settle();
        expectNothingToPay();
    });
});

describe('limits of a dispenser', () => {
    const BUYERS = [[], ['give_tick'], ['get_tick'], ['dispenser'], ['get_tick', 'give_tick', 'dispenser']];
    const WHOLE = BUYERS.flatMap((buyers) => [null, 'give_tick', 'get_tick', 'dispenser', 'ownership']
        .flatMap((by) => [false, true].map((changing) => ({ blocked_by: by, changing, buyers }))));
    const ODD = [
        null, undefined, {}, [], 'free', { blocked_by: null }, { blocked_by: null, changing: false },
        { blocked_by: null, buyers: [] }, { changing: false, buyers: [] }, { ...FREE, blocked_by: undefined },
        { ...FREE, blocked_by: 'somebody' }, { ...FREE, blocked_by: 7 }, { ...FREE, changing: null },
        { ...FREE, changing: 'no' }, { ...FREE, buyers: null }, { ...FREE, buyers: 'dispenser' },
        { ...FREE, buyers: ['ownership'] }, { ...FREE, buyers: [null] },
    ];

    it('are taken in every form the server sends', () => {
        for (const limits of WHOLE) {
            const expected = limits.blocked_by ? 'no' : limits.changing ? 'unsure' : 'yes';
            expect(standing(row({ limits }), COIN).sale, JSON.stringify(limits)).toBe(expected);
            expect(standing(detail({ limits }), COIN).sale, JSON.stringify(limits)).toBe(expected);
        }
    });

    it.each(ODD.map((limits) => [JSON.stringify(limits) ?? 'undefined', limits]))(
        'count as not checked on both pages when they are %s', async (name, limits) => {
            const odd = { payment_limits: limits };
            await openDispenser(serve([row(odd)]));
            expectNothingToPay();
            expect(text()).toContain('This dispenser could not be checked. A payment may buy nothing.');
            cleanup();
            await openShop(serve([row(odd)]));
            expect(code()).toBeNull();
            expect(text()).toContain('This dispenser could not be checked. A payment may buy nothing.');
        },
    );

    it.each([
        ['neither coin nor token', { get_coin: undefined, get_tick: undefined }],
        ['a token that is no text', { get_tick: 7 }],
        ['a price finer than the coin', { get_amount: '0.000000015' }],
        ['a price finer than any token', { get_tick: 'PAY', get_amount: '0.0000000000000000015' }],
    ])('do not matter with %s', async (name, over) => {
        await openDispenser(serve([row(over)]), detail(over));
        expectNothingToPay();
        expect(text()).toContain('This dispenser could not be checked.');
        cleanup();
        await openShop(serve([row(over)]));
        expect(code()).toBeNull();
        expect(text()).toMatch(/This dispenser could not be checked\.|Could not load the dispensers at this address\./);
    });
});

describe('the decimals of a token on the overview', () => {
    const UNCHECKED = 'What the payment buys could not be checked. Do not pay before this page shows it.';
    const coinAndToken = (over) => [row(), row({ action_index: '101', ...TOKEN, ...over })];

    it('are read once for the token chosen and never for the coin', async () => {
        const state = serve(coinAndToken(), { info: { decimals: 0 } });
        await openShop(state);
        expect(state.count('token')).toBe(0);
        await pick('PAY');
        await settle();
        expect(state.calls.at(-1)).toEqual(['token', { COIN, QUERY: 'PAY' }]);
        expect(field().value).toBe('2');
        expect(text()).toContain('1 purchase for 2 PAY');
        expect(drawnCode(code())).toEqual(codeOf(PAY));
        await pick('BTC');
        await pick('PAY');
        await pass(5 * MINUTE);
        expect(state.count('token')).toBe(1);
    });

    it('limit what can be sent', async () => {
        await openShop(serve([row(TOKEN)], { info: { decimals: 0 } }));
        send('5.5');
        expect(text()).toContain('PAY has at most 0 decimals.');
        expect(text()).not.toMatch(/\d purchases? for/);
        send('5');
        expect(text()).toContain('2 purchases for 4 PAY');
    });

    it('need no read where every dispenser names them', async () => {
        const state = serve([row({ ...TOKEN, get_decimals: '1' }), row({ ...TOKEN, action_index: '101', get_decimals: 1 })]);
        await openShop(state);
        send('2.55');
        expect(text()).toContain('PAY has at most 1 decimal.');
        expect(state.count('token')).toBe(0);
    });

    it.each([1e20, -1, 1.5, 'many', 19])('are read from the token when a dispenser names %s', async (odd) => {
        const state = serve([row({ ...TOKEN, get_decimals: odd })]);
        await openShop(state);
        expect(state.count('token')).toBe(1);
        expect(text()).toContain('1 purchase for 2 PAY');
    });

    it.each([
        ['fails', 'fail'], ['names none', { info: {} }], ['names too many', { info: { decimals: 1e20 } }], ['is empty', null],
    ])('leave everything unchecked when the read %s, and recover', async (name, answer) => {
        const state = serve(coinAndToken(), answer);
        await openShop(state);
        await pick('PAY');
        await settle();
        send('2.5');
        expectNothingToPay();
        expect(text()).toContain(UNCHECKED);
        expect(text()).not.toMatch(/\d purchases? for|has at most/);
        expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
        state.answers.token = { info: { decimals: 1 } };
        await pass(MINUTE);
        expect(text()).not.toContain(UNCHECKED);
        expect(field().value).toBe('2.5');
        expect(drawnCode(code())).toEqual(codeOf(PAY));
    });

    it('are asked for again at once on request', async () => {
        const state = serve([row(TOKEN)], 'fail');
        await openShop(state);
        state.answers.token = { info: { decimals: 1 } };
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        await settle();
        expect(text()).toContain('1 purchase for 2 PAY');
    });

    it('are no longer waited for once another currency is chosen', async () => {
        const state = serve(coinAndToken(), 'hang');
        const view = await openShop(state);
        await pick('PAY');
        await settle();
        expectNothingToPay();
        expect(text()).toContain('Loading what the payment buys…');
        expect(state.under).toBe(1);
        await pick('BTC');
        await settle();
        expect(state.under).toBe(0);
        expect(code()).not.toBeNull();
        await pick('PAY');
        view.unmount();
        await settle();
        expect(state.under).toBe(0);
    });

    it('add one read to the three of a round and no more', async () => {
        const state = serve([row(TOKEN)], 'hang');
        await openShop(state);
        Object.assign(state.answers, { addressDispensers: 'hang', addressMempool: 'hang', network: 'hang' });
        await pass(10 * MINUTE);
        expect(state.most).toBeLessThanOrEqual(3);
    });
});

describe('a choice behind a huge stock', () => {
    it('is calculated at once', async () => {
        await openShop(serve([
            row({ action_index: '100', ...TOKEN, escrow_remaining: '1000000000000', give_escrow: '1000000000000' }),
            row({ action_index: '101', ...TOKEN, get_amount: '1', escrow_remaining: '1' }),
            row({ action_index: '102', ...TOKEN, get_amount: '1', escrow_remaining: '1' }),
        ]));
        fireEvent.click(screen.getByRole('button', { name: 'Choose dispenser 102' }));
        expect(field().value).toBe('2000000000002');
        expect(text()).toContain('1 purchase for 1 PAY');
    });

    it('names what is left over at the most purchases one payment can make', async () => {
        const stock = { escrow_remaining: '1000000000000000000', give_escrow: '1000000000000000000' };
        await openShop(serve([row({ ...TOKEN, get_amount: '0.000000000000000001', ...stock })], { info: { decimals: 18 } }));
        send('1');
        expect(text()).toContain('9,007,199,254,740,991 purchases for 0.009007199254740991 PAY');
        expect(text()).toContain('0.990992800745259009 PAY of it buys nothing more and is not returned.');
    });
});
