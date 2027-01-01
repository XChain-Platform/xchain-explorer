// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { closingBadge, closingText } from '../../src/dispenser/closing.js';
import { ShopPage } from '../../src/pages/shop/ShopPage.jsx';
import { DispenserHeader } from '../../src/templates/details/DispenserHeader.jsx';
import { withOffers } from './offerAnswers.js';
import { expectOnlyNamed, expectUnsure } from './paymentPlace.js';

const PAY = 'bc1q2ketcccek4x636xuq27ywexk4sy0e2mg0npv7t';
const MINUTE = 60;
// 11:55 AM in New York, 8:55 AM in Los Angeles.
const START = Date.UTC(2027, 0, 1, 16, 55) / 1000;
const SINCE = START - (10 * MINUTE);
const CLOSING = Object.freeze({ since: SINCE, closes_after: SINCE + 3600 });
const LATE = 'Little time is left. A payment sent now may come too late and then buys nothing';
const ZONE = process.env.TZ;

function terms(coin, overrides) {
    const chain = coin.slice(-4) === 'DOGE' ? 'DOGE' : coin.slice(-3);
    return {
        action: 'DISPENSER', action_index: '100', block_index: '982564', status: 'valid', source: 'owner',
        give_tick: 'XCHAIN', give_coin: chain, give_amount: '1', give_escrow: '10', give_ownership: 0,
        get_coin: chain, get_tick: null, get_amount: '0.001', fiat_amount: null, fiat_code: null,
        oracle_address: null, price_stale: false, ...overrides,
    };
}

const LIMITS = Object.freeze({ blocked_by: null, changing: false, buyers: [] });

function row(coin, { closing, status = 'cancelling', ...rest } = {}) {
    return terms(coin, {
        address: PAY, current_status: status, escrow_remaining: '10', current_expiration: START + 1e6,
        payment_limits: LIMITS, ...(closing === undefined ? {} : { closing }), ...rest,
    });
}

function detail(coin, { closing, status = 'cancelling', ...rest } = {}) {
    return terms(coin, {
        get_address: PAY,
        state: {
            status, give_remaining: '10', expiration: START + 1e6, payment_limits: LIMITS,
            ...(closing === undefined ? {} : { closing }),
        },
        ...rest,
    });
}

const settle = () => act(async () => { for (let turn = 0; turn < 10; turn += 1) await Promise.resolve(); });
const text = () => document.body.textContent;
const code = () => document.querySelector('svg[role="img"]');

async function pass(seconds) {
    for (let left = seconds; left > 0; left -= 10) {
        act(() => { vi.advanceTimersByTime(Math.min(left, 10) * 1000); });
        await settle();
    }
}

function clientFor(state) {
    return {
        read: vi.fn(withOffers((endpoint) => Promise.resolve(endpoint === 'addressDispensers'
            ? { data: state.rows, total: state.rows.length } : { data: [], total: 0 }))),
        readNetwork: vi.fn(() => Promise.resolve({
            coin: { price: { usd: '50000' } }, network: { time: Math.floor(Date.now() / 1000) },
        })),
    };
}

async function openDispenser(coin, closing, rows = [row(coin, { closing })], page = detail(coin, { closing })) {
    const state = { rows };
    render(<DispenserHeader data={page} coin={coin} client={clientFor(state)} />);
    await settle();
    return state;
}

async function openOverview(coin, closing, rows = [row(coin, { closing })]) {
    const state = { rows };
    render(<ShopPage coin={coin} id={PAY} client={clientFor(state)} />);
    await settle();
    return state;
}

const PAGES = [
    ['the page of one dispenser', openDispenser, 'This dispenser', ''],
    ['the overview', openOverview, 'Dispenser #100', ' there'],
];

function expectBeforeCode(words) {
    const warning = [...document.querySelectorAll('p')].find((node) => node.textContent === words);
    expect(warning, `${words}\n${text()}`).toBeTruthy();
    expect(warning.compareDocumentPosition(code()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
}

function expectNothingToPay() {
    expect(code()).toBeNull();
    expectOnlyNamed(PAY);
    expect(text()).not.toMatch(/send exactly|0\.001/i);
}

beforeEach(() => {
    process.env.TZ = 'America/New_York';
    vi.useFakeTimers({ now: START * 1000 });
});

afterEach(() => {
    expect(text()).not.toMatch(/being cancelled|Cancelling|NaN|undefined|Invalid Date/i);
    cleanup();
    vi.useRealTimers();
    if (ZONE === undefined) Reflect.deleteProperty(process.env, 'TZ');
    else process.env.TZ = ZONE;
});

describe.each(PAGES)('a closing dispenser on %s', (name, open, subject, there) => {
    it.each([['BTC', 5], ['LTC', 20], ['DOGE', 50]])('says for %s when it closes', async (coin, blocks) => {
        await open(coin, CLOSING);
        expectBeforeCode(`${subject} is closing. It closes in about 50 minutes (about ${blocks} more blocks), `
            + `around 12:45 PM. Until then you can still buy${there}. A payment confirmed after that buys nothing${there}.`);
        expect(screen.getAllByText('Closing, about 50 min').length).toBeGreaterThan(0);
    });

    it('tells the time in the zone of the visitor', async () => {
        process.env.TZ = 'America/Los_Angeles';
        await open('BTC', CLOSING);
        expect(text()).toContain('around 9:45 AM.');
    });

    it('counts down while the page stays open', async () => {
        await open('BTC', CLOSING);
        await pass(20 * MINUTE);
        expect(text()).toContain('It closes in about 30 minutes (about 3 more blocks), around 12:45 PM.');
        expect(screen.getAllByText('Closing, about 30 min').length).toBeGreaterThan(0);
    });

    it.each([
        ['BTC', 16, 14, 'about 14 minutes (about 2 more blocks)'],
        ['LTC', 5, 3, 'about 3 minutes (about 2 more blocks)'],
        ['DOGE', 2, 1, 'about 1 minute (about 1 more block)'],
    ])('warns on %s only when less than one and a half blocks are left', async (coin, before, after, words) => {
        await open(coin, CLOSING);
        await pass((50 - before) * MINUTE);
        expect(text()).toContain(`Until then you can still buy${there}.`);
        expect(text()).not.toContain('Little time is left');
        await pass((before - after) * MINUTE);
        expectBeforeCode(`${subject} is closing. It closes in ${words}, around 12:45 PM. ${LATE}${there}.`);
        expect(text()).not.toContain('you can still buy');
    });

    it.each([['BTC'], ['LTC'], ['DOGE']])('shows nothing to pay on %s once the time is over', async (coin) => {
        await open(coin, CLOSING);
        await pass(49 * MINUTE);
        expect(code()).not.toBeNull();
        await pass(90);
        expectNothingToPay();
        expect(text()).toContain('This dispenser is closing. It can close with any of the next blocks. A payment may buy nothing.');
        expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    });

    it.each([
        ['BTC', undefined], ['BTC', null], ['BTC', {}], ['BTC', { closes_after: 'soon' }], ['BTC', { closes_after: 1e20 }], ['TBTC', CLOSING],
    ])(
        'promises no time on %s with the answer %o', async (coin, closing) => {
            await open(coin, closing);
            expectBeforeCode(`${subject} is closing. A payment confirmed after it closes buys nothing${there}.`);
            expect(screen.getAllByText('Closing').length).toBeGreaterThan(0);
            expect(text()).not.toMatch(/minutes|more block/);
            await pass(55 * MINUTE);
            expect(code()).not.toBeNull();
        },
    );
});

describe('the words of a dispenser whose time is over', () => {
    it('never name the block that closes it, as the next one can carry the time of the end itself', () => {
        const over = row('BTC', { closing: CLOSING });
        act(() => { vi.setSystemTime((CLOSING.closes_after - 1) * 1000); });
        expect(closingBadge(over, 'BTC')).toBe('Closing, about 1 min');
        for (const late of [0, 1, 60, 7200]) {
            vi.setSystemTime((CLOSING.closes_after + late) * 1000);
            expect(closingText(over, 'BTC', 100)).toBe('Dispenser #100 is closing. It can close with any of the next blocks. '
                + 'A payment sent now may come too late and then buys nothing there.');
            expect(closingBadge(over, 'BTC')).toBe('Can close with any block');
        }
    });
});

describe('a closing dispenser and newer answers', () => {
    it('is told on a page that was loaded before the cancel', async () => {
        await openDispenser('BTC', null, [row('BTC', { closing: CLOSING })], detail('BTC', { status: 'open', closing: null }));
        expect(text()).toContain('It closes in about 50 minutes');
        expect(screen.getByText('Closing, about 50 min')).toBeTruthy();
    });

    it('keeps its time while a list still calls it open', async () => {
        await openDispenser('BTC', CLOSING, [row('BTC', { status: 'open', closing: null })]);
        expect(text()).toContain('It closes in about 50 minutes');
    });

    it('is told as closed once it is', async () => {
        const state = await openDispenser('BTC', CLOSING);
        state.rows = [row('BTC', { status: 'cancelled', closing: null })];
        await pass(MINUTE);
        expectNothingToPay();
        expect(text()).toContain('This dispenser is cancelled. A payment would buy nothing.');
    });
});

describe('several dispensers on the overview', () => {
    const receipt = () => screen.getByRole('region', { name: 'What the payment buys' });
    const later = { ...CLOSING, closes_after: CLOSING.closes_after + (5 * MINUTE) };
    const both = (first, second) => [row('BTC', { action_index: '90', closing: first }), row('BTC', { closing: second })];

    async function buyAtBoth(rows) {
        await openOverview('BTC', null, rows);
        fireEvent.change(screen.getByRole('textbox', { name: 'Amount to send' }), { target: { value: '0.011' } });
    }

    it('says when the first of those closes that the payment buys from, and marks each card with its own time', async () => {
        await buyAtBoth(both(later, CLOSING));
        expectBeforeCode('Dispensers #90 and #100 are closing. The first closes in about 50 minutes (about 5 more blocks), '
            + 'around 12:45 PM. A payment confirmed after one closes buys nothing there.');
        const card = (index) => within(screen.getByRole('article', { name: `Dispenser ${index}` }));
        expect(card(90).getByText('Closing, about 55 min')).toBeTruthy();
        expect(card(100).getByText('Closing, about 50 min')).toBeTruthy();
        expect(within(receipt()).getByText('Closing, about 55 min')).toBeTruthy();
        await pass(37 * MINUTE);
        expectBeforeCode('Dispensers #90 and #100 are closing. The first closes in about 13 minutes (about 2 more blocks), '
            + `around 12:45 PM. ${LATE} there.`);
    });

    it('asks for no exact amount once the time of one it reaches is over, and offers what the other surely sells', async () => {
        await buyAtBoth(both(later, CLOSING));
        await pass(51 * MINUTE);
        expectUnsure(PAY);
        expect(text()).toContain('The rest depends on Dispenser #100, which comes first and may not sell right now.');
        fireEvent.click(screen.getByRole('button', { name: 'Use 0.01 BTC' }));
        expectBeforeCode('Dispenser #90 is closing. It closes in about 4 minutes (about 1 more block), around 12:50 PM. '
            + `${LATE} there.`);
    });

    it('promises no time for several while it is not known of all', async () => {
        await buyAtBoth(both(CLOSING, undefined));
        expectBeforeCode('Dispensers #90 and #100 are closing. A payment confirmed after they close buys nothing there.');
    });

    const open = () => row('BTC', { action_index: '200', status: 'open', closing: null, get_amount: '0.002' });

    it('names the one that closes only for a payment that buys there', async () => {
        await openOverview('BTC', null, [
            row('BTC', { action_index: '90', status: 'open', closing: null, escrow_remaining: '1' }), row('BTC', { closing: CLOSING }),
        ]);
        expect(text()).not.toContain('Dispenser #100 is closing.');
        fireEvent.change(screen.getByRole('textbox', { name: 'Amount to send' }), { target: { value: '0.002' } });
        expectBeforeCode('Dispenser #100 is closing. It closes in about 50 minutes (about 5 more blocks), around 12:45 PM. '
            + 'Until then you can still buy there. A payment confirmed after that buys nothing there.');
    });

    it('counts on no purchase at one whose time is over, and asks for no exact amount while it comes first', async () => {
        await openOverview('BTC', null, [row('BTC', { closing: CLOSING }), open()]);
        await pass(51 * MINUTE);
        expectUnsure(PAY);
        const card = screen.getByRole('article', { name: 'Dispenser 100' });
        expect(card.textContent).toContain('Not for sale now');
        expect(card.textContent).toContain('Can close with any block');
        fireEvent.change(screen.getByRole('textbox', { name: 'Amount to send' }), { target: { value: '0.002' } });
        expect(text()).toContain('It depends on Dispenser #100, which comes first and may not sell right now.');
        expect(within(receipt()).getByText('Can close with any block')).toBeTruthy();
        expectUnsure(PAY);
        expect(screen.queryByRole('button', { name: /^Use / })).toBeNull();
    });
});
