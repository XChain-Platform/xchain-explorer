// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AddressPage } from '../../src/pages/address/AddressPage.jsx';
import { ShopPage } from '../../src/pages/shop/ShopPage.jsx';
import { DispenserHeader } from '../../src/templates/details/DispenserHeader.jsx';
import { hundred, withOffers } from './offerAnswers.js';
import { expectOnlyNamed, expectUnsure } from './paymentPlace.js';

const COIN = 'BTC';
const OWNER = 'bc1q54485h9ntcnv6euhtvrz5ffk3082wkez3ax7xa';
const PAY = 'bc1q2ketcccek4x636xuq27ywexk4sy0e2mg0npv7t';
const FREE = Object.freeze({ blocked_by: null, changing: false, buyers: [] });
const DOLLARS = Object.freeze({ fiat_amount: '5.00', fiat_code: 'USD', get_amount: '0' });
const ORACLE = Object.freeze({ ...DOLLARS, fiat_amount: null, oracle_address: OWNER });
const WAITING = 'Waiting payments may take what is left. A payment after that buys nothing.';
const SERVED_FIRST = 'This address has several dispensers, and an older one may take your payment first. '
    + 'The overview shows what an amount buys where that is sure.';
const now = () => Math.floor(Date.now() / 1000);

function terms(overrides = {}) {
    return {
        action: 'DISPENSER', action_index: '100', block_index: '982564', status: 'valid', source: OWNER,
        give_tick: 'XCHAIN', give_coin: 'BTC', give_amount: '1', give_escrow: '5', give_ownership: 0,
        get_coin: 'BTC', get_tick: null, get_amount: '0.001', fiat_amount: null, fiat_code: null,
        oracle_address: null, price_stale: false, ...overrides,
    };
}

// The same dispenser as the list and as its own page serve it.
function row({ status = 'open', left = '5', expiration = now() + 1e6, limits = FREE, ...rest } = {}) {
    return terms({
        address: PAY, current_status: status, escrow_remaining: left,
        current_expiration: expiration, payment_limits: limits, ...rest,
    });
}

function detail({ status = 'open', left = '5', expiration = now() + 1e6, limits = FREE, ...rest } = {}) {
    return terms({
        get_address: PAY,
        state: {
            status, give_remaining: left, expiration, allow_list: null, block_list: null, payment_limits: limits,
        },
        ...rest,
    });
}

function clientFor(rows, { total = rows.length, pending = 0, blockTime = now(), usd = '50000' } = {}) {
    return {
        read: vi.fn(withOffers((endpoint) => Promise.resolve({
            addressDispensers: { data: rows, total }, token: { info: { decimals: 8 } },
        }[endpoint] ?? { data: [], total: pending }))),
        readNetwork: vi.fn(() => Promise.resolve({
            coin: { price: { usd } }, network: { block: 983000, time: blockTime },
        })),
    };
}

const settle = () => act(async () => { await new Promise((resolve) => { setTimeout(resolve, 0); }); });

async function openDetail(data, { rows = [row()], client = clientFor(rows), onReload, ...options } = {}) {
    const used = Object.keys(options).length > 0 ? clientFor(rows, options) : client;
    const view = render(<DispenserHeader data={data} coin={COIN} client={used} onReload={onReload} />);
    await settle();
    return { ...view, client: used, text: () => view.container.textContent };
}

async function openShop(rows, { client = null, ...options } = {}) {
    const used = client ?? clientFor(rows, options);
    const view = render(<ShopPage coin={COIN} id={PAY} client={used} />);
    await settle();
    return { ...view, client: used, text: () => view.container.textContent };
}

// A page that must not ask for money shows no code, price, address, amount field or words to send.
function expectNoPayment({ container }, fields = 0) {
    expect(container.querySelector('svg[role="img"]')).toBeNull();
    expect(container.textContent).not.toMatch(/send exactly|send \S+ to this address/i);
    expect(screen.queryAllByRole('textbox')).toHaveLength(fields);
    expect(container.textContent).not.toMatch(/0\.001 (?:BTC|PAYME)/);
    expectOnlyNamed(PAY);
}

function expectPayment({ container }) {
    expect(container.querySelector('svg[role="img"]')).not.toBeNull();
}

function expectAboveCode({ container }, text) {
    const warning = [...container.querySelectorAll('p')].find((node) => node.textContent === text);
    expect(warning, text).toBeTruthy();
    const code = container.querySelector('svg[role="img"]');
    expect(warning.compareDocumentPosition(code) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
}

const result = () => screen.getByRole('region', { name: 'What the payment buys' });

function send(value) {
    fireEvent.change(screen.getByRole('textbox'), { target: { value } });
}

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe('lists that decide who may buy', () => {
    const blocked = (by) => ({ ...FREE, blocked_by: by, buyers: [by] });
    const reasons = [
        ['the token sold', 'give_tick', 'A list of XCHAIN blocks the payment address, so nobody can buy.'],
        ['the token paid', 'get_tick', 'A list of PAYME blocks the payment address, so nobody can buy.'],
        ['the dispenser', 'dispenser', 'A list of this dispenser blocks the payment address, so nobody can buy.'],
        ['a lost ownership', 'ownership', 'This dispenser no longer holds the ownership it sells.'],
    ];

    it.each(reasons)('never offer a dispenser whose payment address fails one of %s', async (name, by, reason) => {
        const kind = { limits: blocked(by), get_tick: by === 'get_tick' ? 'PAYME' : null };
        const page = await openDetail(detail(kind), { rows: [row(kind)] });
        expectNoPayment(page);
        expect(page.text()).toContain(`Not for sale${reason} A payment would buy nothing.`);
        expect(page.text()).toContain('No dispenser at this address is for sale now.');
        cleanup();

        const shop = await openShop([row(kind)]);
        expectNoPayment(shop);
        expect(screen.getByRole('heading', { name: 'Not for sale' })).toBeTruthy();
        expect(shop.text()).toContain(`Dispenser #100: ${reason} A payment would buy nothing.`);
        expect(screen.getByRole('link', { name: 'Dispenser #100' }).getAttribute('href')).toBe('/BTC/dispenser/100');
    });

    it.each([
        [['give_tick'], 'XCHAIN'],
        [['get_tick'], 'PAYME'],
        [['dispenser'], 'this dispenser'],
        [['get_tick', 'give_tick'], 'PAYME and XCHAIN'],
    ])('warn above the code when %j can refuse a buyer', async (buyers, names) => {
        const kind = { limits: { ...FREE, buyers }, get_tick: 'PAYME', get_amount: '3' };
        const text = `Not everyone may buy here. A list of ${names} decides who. `
            + 'If your address is not allowed, your payment buys nothing and is not returned.';
        expectAboveCode(await openDetail(detail(kind), { rows: [row(kind)] }), text);
        cleanup();
        const view = await openShop([row(kind)]);
        expect(screen.getByText('Limited buyers').parentElement.title).toBe(text);
        expect(screen.getByRole('textbox').value).toBe('3');
        expectAboveCode(view, 'It depends on your address: Dispenser #100 sells only to some addresses. '
            + 'If yours is not one of them, it gives you nothing and your payment is not returned.');
    });

    it('mark the card, and only the card, until a payment gets to the limited dispenser', async () => {
        const view = await openShop([row(), row({ action_index: '101', limits: { ...FREE, buyers: ['dispenser'] } })]);
        expect(screen.getAllByText('Limited buyers')).toHaveLength(1);
        expect(within(screen.getByRole('article', { name: 'Dispenser 101' })).getByText('Limited buyers')).toBeTruthy();
        expect(view.text()).not.toMatch(/some addresses/);
        send('0.006');
        expectAboveCode(view, 'The rest depends on your address: Dispenser #101 sells only to some addresses. '
            + 'If yours is not one of them, it gives you nothing and your payment is not returned.');
    });

    it.each([
        ['could not be read', { limits: null }, 'This dispenser could not be checked.'],
        ['are not served', { limits: undefined, payment_limits: undefined }, 'This dispenser could not be checked.'],
        ['are about to change', { limits: { ...FREE, changing: true } },
            'The lists that decide who may buy here are changing.'],
    ])('keep the payment hidden while they %s', async (name, kind, reason) => {
        const onReload = vi.fn();
        const data = detail(kind);
        if (name === 'are not served') delete data.state.payment_limits;
        const page = await openDetail(data, { rows: [row(kind)], onReload });
        expectNoPayment(page);
        expect(page.text()).toContain(`${reason} A payment may buy nothing.`);
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(onReload).toHaveBeenCalledTimes(1);
        await settle();
        cleanup();
        const shop = await openShop([row(kind)]);
        expectNoPayment(shop);
        expect(shop.text()).toContain(reason);
    });
});

describe('reads behind the payment details', () => {
    const PAGES = [
        ['the dispenser page', (client) => render(<DispenserHeader data={detail()} coin={COIN} client={client} />)],
        ['the overview', (client) => render(<ShopPage coin={COIN} id={PAY} client={client} />)],
    ];
    const READS = ['addressDispensers', 'addressMempool', 'network'];

    // Holds back or fails one read and answers the others.
    function clientWith(name, answer) {
        const client = clientFor([row()]);
        const { read, readNetwork } = client;
        const state = { answer };
        client.read = vi.fn(withOffers((endpoint, ...rest) => (
            endpoint === name && state.answer ? state.answer() : read(endpoint, ...rest)
        )));
        client.readNetwork = vi.fn((...rest) => (
            name === 'network' && state.answer ? state.answer() : readNetwork(...rest)
        ));
        return { client, release: () => { state.answer = null; } };
    }

    describe.each(PAGES)('of %s', (page, open) => {
        it.each(READS)('show nothing to pay while %s is not answered', async (name) => {
            let finish;
            const held = new Promise((resolve) => { finish = resolve; });
            const { client } = clientWith(name, () => held);
            const view = open(client);
            await settle();
            expectNoPayment(view);
            expect(view.container.textContent).toMatch(/Loading the /);
            finish({
                addressDispensers: { data: [row()], total: 1 },
                addressMempool: { total: 0 },
                network: { network: { time: now() } },
            }[name]);
            await settle();
            expectPayment(view);
            expect(view.container.textContent).not.toMatch(/Loading the /);
        });

        it.each(READS)('offer another try after %s failed', async (name) => {
            const { client, release } = clientWith(name, () => Promise.reject(new Error('offline')));
            const view = open(client);
            await settle();
            expectNoPayment(view);
            expect(view.container.textContent).toMatch(/Could not load the .*Do not pay before this page shows how\./);
            release();
            fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
            expectNoPayment(view);
            await settle();
            expectPayment(view);
        });

        it.each([
            ['addressDispensers', { data: [row()] }],
            ['addressDispensers', { total: 1 }],
            ['addressMempool', {}],
            ['network', null],
        ])('treat an unreadable answer of %s as failed: %j', async (name, answer) => {
            const view = open(clientWith(name, () => Promise.resolve(answer)).client);
            await settle();
            expectNoPayment(view);
            expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
        });
    });

    it('never show the answer of one address at another', async () => {
        const other = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4';
        const client = clientFor([row()]);
        const view = render(<ShopPage coin={COIN} id={PAY} client={client} />);
        await settle();
        expectPayment(view);
        client.read = vi.fn(() => new Promise(() => {}));
        view.rerender(<ShopPage coin={COIN} id={other} client={client} />);
        expect(view.container.textContent).not.toContain(PAY);
        expectOnlyNamed(other);
    });
});

describe('the calculator beside an older dispenser it cannot calculate', () => {
    const newer = row({ action_index: '200', give_tick: 'NEWER' });

    it.each([
        ['dollars', DOLLARS, 'is priced in dollars'],
        ['an oracle price', ORACLE, 'has an oracle price'],
        ['dollars but no rate now', { ...DOLLARS, price_stale: true }, 'is priced in dollars'],
        ['a buyer list', { limits: { ...FREE, buyers: ['dispenser'] } }, 'sells only to some addresses'],
        ['an unknown stock', { left: null }, 'may not sell'],
    ])('promises nothing of the newer one: %s', async (name, kind, doubt) => {
        const view = await openShop([row({ ...kind, action_index: '9' }), newer]);
        expect(screen.getByRole('textbox').value).toBe('0.001');
        send('0.002');
        expect(result().textContent).not.toContain('NEWER');
        expect(result().textContent).toMatch(/^You getIt depends on /);
        expect(result().textContent).toContain('Dispenser #9');
        expect(result().textContent).toContain(doubt);
        expect(within(result()).queryByRole('list')).toBeNull();
        expect(view.container.querySelector('desc').textContent).toBe('Holds the address only.');
    });

    it('keeps what an older dispenser certainly gives and stops at the next one', async () => {
        const view = await openShop([
            row({ action_index: '1', give_tick: 'FIRST', left: '2' }),
            row({ ...DOLLARS, action_index: '2' }),
            newer,
        ]);
        expect(screen.getByRole('textbox').value).toBe('0.001');
        send('0.005');
        expect(within(result()).getAllByText('2 FIRST')).toHaveLength(2);
        expect(result().textContent).not.toContain('NEWER');
        expect(view.text()).toContain('The rest depends on the rate when your payment arrives: Dispenser #2 is priced in dollars.');
    });

    it('passes over an older dispenser that serves nobody', async () => {
        await openShop([
            row({ ...DOLLARS, action_index: '1', limits: { ...FREE, blocked_by: 'give_tick', buyers: ['give_tick'] } }),
            row({ ...DOLLARS, action_index: '2', expiration: now() - 5 }),
            row({ action_index: '3', limits: { ...FREE, buyers: ['dispenser'] }, get_amount: '0.5' }),
            newer,
        ]);
        send('0.002');
        expect(within(result()).getAllByText('2 NEWER')).toHaveLength(2);
    });

    it('never tells to send more for another dispenser', async () => {
        const view = await openShop([row(), row({ action_index: '101', get_amount: '5', give_tick: 'DEAR' })]);
        send('0.001');
        expect(view.text()).not.toMatch(/raise the amount/i);
    });
});

describe('expiration', () => {
    it.each([['past', -1], ['0', null], ['none', undefined]])('hides the payment when it is %s', async (name, offset) => {
        const expiration = offset === null ? 0 : offset === undefined ? null : now() + offset;
        const view = await openDetail(detail({ expiration }), { rows: [] });
        expectNoPayment(view);
        expect(view.text()).toContain('This dispenser is expired.');
        cleanup();
        const shop = await openShop([row({ expiration })]);
        expectNoPayment(shop);
        expect(screen.getByRole('heading', { name: 'No open dispensers' })).toBeTruthy();
    });

    it('hides the payment in the last hour and warns in the last day', async () => {
        const soon = { expiration: now() + 1800 };
        expectNoPayment(await openDetail(detail(soon), { rows: [row(soon)] }));
        expect(screen.getByText('This dispenser expires within the hour. A payment may buy nothing.')).toBeTruthy();
        cleanup();
        expectNoPayment(await openShop([row(soon)]));
        cleanup();
        const today = { expiration: now() + (5 * 3600) + 60 };
        const text = 'This dispenser expires in about 5 hours. A payment confirmed after that buys nothing.';
        expectAboveCode(await openDetail(detail(today), { rows: [row(today)] }), text);
        cleanup();
        const shop = await openShop([row(today)]);
        expectAboveCode(shop, 'Dispenser #100 expires in about 5 hours. A payment confirmed after that buys nothing there.');
        const [badge, onCard] = screen.getAllByText('Expires in 5 h').map((node) => node.parentElement);
        expect([badge.title, onCard.title]).toEqual([text, text]);
        expect(result().contains(badge)).toBe(true);
    });

    it('takes the payment details away from a page that stays open', async () => {
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
        const expiration = now() + 3660;
        for (const open of [
            () => openDetail(detail({ expiration }), { rows: [row({ expiration })] }),
            () => openShop([row({ expiration })]),
        ]) {
            const view = await open();
            expectPayment(view);
            act(() => { vi.advanceTimersByTime(90000); });
            expectNoPayment(view);
            cleanup();
            vi.setSystemTime((expiration - 3660) * 1000);
        }
    });
});

describe('open dispensers of a busy address', () => {
    it('asks for the open ones, oldest first', async () => {
        const { client } = await openShop([row()]);
        expect(client.read).toHaveBeenCalledWith(
            'dispensers', { COIN },
            { query: { address: PAY, open: 1, accepts: 'coin', order: 'oldest', limit: 100 }, signal: expect.any(AbortSignal) },
        );
    });

    it('never says that there are none while some were not read', async () => {
        const rows = Array.from({ length: 100 }, (_, index) => row({ action_index: String(index + 1), address: OWNER }));
        const view = await openDetail(detail({ action_index: '900' }), { rows, total: 130 });
        expect(view.text()).toContain('This address has more dispensers than could be checked.');
        expect(view.text()).not.toMatch(/no open dispensers/i);
        expectNoPayment(view);
        cleanup();
        rows[49] = row({ action_index: '50' });
        const known = await openDetail(detail({ action_index: '50' }), { rows, total: 130 });
        expectPayment(known);
        expect(known.text()).not.toContain(SERVED_FIRST);
    });

    it('shows no result for a payment that can reach dispensers which were not read', async () => {
        const rows = hundred([row()], (index) => row({ action_index: String(101 + index), get_amount: '5' }));
        const view = await openShop(rows, { total: 101 });
        send('0.006');
        expect(result().textContent).toBe('You getThis amount can reach dispensers after the 100 oldest ones that take BTC. '
            + 'What it buys there cannot be shown here.');
        expect(view.text()).not.toMatch(/In this payment/);
        expectUnsure(PAY);
        fireEvent.click(screen.getByRole('button', { name: 'Use 0.005 BTC' }));
        expect(screen.getByRole('textbox').value).toBe('0.005');
        expect(view.text()).toContain('5 purchases for 0.005 BTC');
        expect(view.text()).toContain('Send exactly0.005 BTC');
    });

    it('keeps the button on the address page while some were not read', async () => {
        const client = clientFor([row({ address: OWNER })], { total: 101 });
        const { read } = client;
        client.read = vi.fn((endpoint, params) => (
            endpoint === 'address' ? Promise.resolve({ address: params.QUERY }) : read(endpoint, params)
        ));
        client.readCount = vi.fn(() => Promise.resolve({ total: 0 }));
        render(<AddressPage coin={COIN} id={PAY} client={client} />);
        expect(await screen.findByRole('link', { name: 'Dispensers at this address' })).toBeTruthy();
    });
});

describe('what may have changed since the page was read', () => {
    it('warns above the code about one waiting payment', async () => {
        const price = { get_tick: 'PAYME' };
        expectAboveCode(await openDetail(detail(price), { rows: [row(price)], pending: 1 }), WAITING);
        cleanup();
        expectAboveCode(await openShop([row(price)], { pending: 1 }), WAITING);
        cleanup();
        expect((await openShop([row(price)])).text()).not.toContain(WAITING);
    });

    it('warns above the code when the newest block is hours old', async () => {
        const old = { blockTime: now() - (7 * 3600) - 5 };
        const text = 'The newest block known here is 7 hours old. This page may be out of date.';
        expectAboveCode(await openDetail(detail(), old), text);
        cleanup();
        expectAboveCode(await openShop([row()], old), text);
        cleanup();
        expect((await openShop([row()], { blockTime: now() - 3600 })).text()).not.toContain('newest block');
    });

    it('takes the payment away when no newer answer came for three minutes', async () => {
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
        for (const open of [() => openDetail(detail()), () => openShop([row()])]) {
            const view = await open();
            const fields = screen.queryAllByRole('textbox').length;
            act(() => { vi.advanceTimersByTime(150000); });
            expectPayment(view);
            act(() => { vi.advanceTimersByTime(30000); });
            // Only the field of the calculator stays, with what the visitor typed.
            expectNoPayment(view, fields);
            cleanup();
        }
    });
});

describe('cards of the overview', () => {
    it('all stay readable, and say in words which ones a payment buys from', async () => {
        await openShop([row(), row({ action_index: '101', get_amount: '9' })]);
        const marked = (index) => within(screen.getByRole('article', { name: `Dispenser ${index}` })).queryByText('In this payment');
        expect([marked(100) !== null, marked(101)]).toEqual([true, null]);
        expect(screen.getByRole('article', { name: 'Dispenser 101' }).className).not.toMatch(/dimmed|selected/);
        send('');
        expect(marked(100)).toBeNull();
    });
});

describe('requests', () => {
    it('stay the same for 2 and 100 dispensers of every kind', async () => {
        const kinds = [{}, DOLLARS, ORACLE, { limits: { ...FREE, buyers: ['dispenser'] } }, { limits: null }];
        const counts = [];
        for (const size of [2, 100]) {
            const rows = Array.from({ length: size }, (_, index) => row({
                ...kinds[index % kinds.length], action_index: String(index + 1),
            }));
            const shop = await openShop(rows);
            const page = await openDetail(detail(), { rows });
            counts.push([shop, page].map(({ client }) => (
                client.read.mock.calls.length + client.readNetwork.mock.calls.length
            )));
            cleanup();
        }
        expect(counts).toEqual([[5, 3], [5, 3]]);
    });
});
