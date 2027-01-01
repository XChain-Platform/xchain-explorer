// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ShopPage } from '../../src/pages/shop/ShopPage.jsx';
import { DispenserHeader } from '../../src/templates/details/DispenserHeader.jsx';
import { pickCurrency, sendMenu } from './currencyPick.js';
import { withOffers } from './offerAnswers.js';
import { expectOnlyNamed } from './paymentPlace.js';

const COIN = 'BTC';
const OWNER = 'bc1q54485h9ntcnv6euhtvrz5ffk3082wkez3ax7xa';
const PAY = 'bc1q2ketcccek4x636xuq27ywexk4sy0e2mg0npv7t';
const STRANGER = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4';
const TOKEN = Object.freeze({ get_tick: 'PAYME', get_amount: '3' });
const DOLLARS = Object.freeze({ fiat_amount: '5.00', fiat_code: 'USD', get_amount: '0' });
const ORACLE = Object.freeze({ ...DOLLARS, fiat_amount: null, oracle_address: OWNER });
const HIDDEN = 'Waiting coin payments are not shown here.';
const WAITING = 'Waiting payments may take what is left. A payment after that buys nothing.';
const FASTER = 'Somebody else may be faster, and your payment may then buy nothing.';
const now = () => Math.floor(Date.now() / 1000);

function terms(overrides) {
    return {
        action: 'DISPENSER', action_index: '200', block_index: '982564', status: 'valid', source: OWNER,
        give_tick: 'XCHAIN', give_coin: 'BTC', give_amount: '1', give_escrow: '90', give_ownership: 0,
        get_coin: 'BTC', get_tick: null, get_amount: '0.001', fiat_amount: null, fiat_code: null,
        oracle_address: null, price_stale: false, ...overrides,
    };
}

const LIMITS = { blocked_by: null, changing: false, buyers: [] };

function row({ left = '80', expiration = now() + 1e6, ...rest } = {}) {
    return terms({
        address: PAY, current_status: 'open', escrow_remaining: left, current_expiration: expiration,
        payment_limits: LIMITS, ...rest,
    });
}

function detail({ left = '80', expiration = now() + 1e6, ...rest } = {}) {
    return terms({
        get_address: PAY, state: { status: 'open', give_remaining: left, expiration, payment_limits: LIMITS }, ...rest,
    });
}

function clientFor(rows, { total = rows.length, waiting = [], waitingTotal = waiting.length, network } = {}) {
    return {
        read: vi.fn(withOffers((endpoint) => Promise.resolve({
            addressDispensers: { data: rows, total },
            addressMempool: { data: waiting, total: waitingTotal },
            token: { info: { decimals: 8 } },
        }[endpoint]))),
        readNetwork: vi.fn(() => Promise.resolve({
            coin: { price: { usd: '50000' } }, network: network === undefined ? { time: now() } : network,
        })),
    };
}

const settle = () => act(async () => { await new Promise((resolve) => { setTimeout(resolve, 0); }); });

async function open(element, client) {
    const view = render(element);
    await settle();
    return { ...view, client, text: () => view.container.textContent };
}

function openPage(kind = {}, options = {}) {
    const client = clientFor(options.rows ?? [row(kind)], options);
    return open(<DispenserHeader data={detail(kind)} coin={COIN} client={client} />, client);
}

function openShop(rows, { address = PAY, ...options } = {}) {
    const client = clientFor(rows, options);
    return open(<ShopPage coin={COIN} id={address} client={client} />, client);
}

const code = ({ container }) => container.querySelector('svg[role="img"]');

function expectAboveCode(view, text) {
    const warning = [...view.container.querySelectorAll('p')].find((node) => node.textContent === text);
    expect(warning, text).toBeTruthy();
    expect(warning.compareDocumentPosition(code(view)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
}

function expectNothingToPay(view, address = PAY) {
    expect(code(view)).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    if (address === PAY) expectOnlyNamed(PAY);
    else expect(view.text()).not.toContain(PAY);
    expect(view.text()).toContain(address);
    expect(view.text()).not.toMatch(/send exactly|\d (?:BTC|PAYME|USD)\b/i);
}

const result = () => screen.getByRole('region', { name: 'What the payment buys' });
const reached = () => [...result().querySelectorAll('[aria-label="Dispensers this payment reaches"] > li')]
    .map(({ textContent }) => textContent);
const card = (index) => within(screen.getByRole('article', { name: `Dispenser ${index}` }));

afterEach(cleanup);

describe('waiting payments to a dispenser paid in coin', () => {
    it.each([
        ['a fixed price', {}], ['a dollar price', DOLLARS], ['an oracle price', ORACLE],
    ])('are never counted with %s', async (name, price) => {
        for (const waiting of [[], [{ source: STRANGER }]]) {
            const page = await openPage(price, { waiting });
            expect(page.text()).toContain(HIDDEN);
            expect(page.text()).not.toMatch(/pending/);
            expect(page.text()).not.toContain(WAITING);
            cleanup();
            const shop = await openShop([row(price)], { waiting });
            expect(shop.text()).not.toMatch(/pending|waiting/i);
            cleanup();
        }
    });

    it('are not counted on the page of a finished dispenser either', async () => {
        const page = await openPage({ left: '0' });
        expect(page.text()).toContain('This dispenser is empty.');
        expect(page.text()).not.toMatch(/pending/);
    });

    it.each([
        ['1', 'Only 1 purchase is left. '], ['2', 'Only 2 purchases are left. '],
        ['5', 'Only 5 purchases are left. '], ['6', null],
    ])('can be faster when %s purchases are left', async (left, start) => {
        const page = await openPage({ left });
        if (start) expectAboveCode(page, `${start}${FASTER}`);
        else expect(page.text()).not.toContain('Somebody else');
        expect(code(page)).not.toBeNull();
        cleanup();
        const shop = await openShop([row({ left })]);
        expect(card(200).getByText(start ? `Only ${left} left` : `${left} left`)).toBeTruthy();
        expect(screen.queryAllByTitle('Nearly sold out. Somebody else may be faster.')).toHaveLength(start ? 1 : 0);
        expect(shop.text()).not.toMatch(/Somebody else|purchases? (?:is|are) left/);
    });

    it('mark only the card that is nearly sold out', async () => {
        await openShop([row({ action_index: '1' }), row({ left: '1', get_amount: '0.0001' })]);
        expect(card(200).getByText('Only 1 left').className).toMatch(/warning/);
        expect(card(1).getByText('80 left')).toBeTruthy();
    });
});

describe('waiting payments to a dispenser paid in a token', () => {
    it.each([
        ['none', [], 0, '0 pending', false],
        ['one of a stranger', [STRANGER], 1, '1 pending', true],
        ['only its own', [PAY, PAY.toUpperCase()], 2, '0 pending', false],
        ['its own and one of a stranger', [PAY, STRANGER], 2, '1 pending', true],
        ['its own and one without a sender', [PAY, null], 2, '1 pending', true],
        ['its own and some beyond the answer', [PAY], 3, '2 pending', true],
    ])('are counted without its own: %s', async (name, sources, waitingTotal, chip, warns) => {
        const options = { waiting: sources.map((source) => ({ source })), waitingTotal };
        const page = await openPage({ ...TOKEN, left: '1' }, options);
        expect(screen.getByText(chip)).toBeTruthy();
        expect(page.text().includes(WAITING)).toBe(warns);
        expect(page.text()).not.toContain(HIDDEN);
        expect(page.text()).not.toContain('Somebody else');
        cleanup();
        const shop = await openShop([row(TOKEN)], options);
        expect(shop.text().includes(WAITING)).toBe(warns);
        expect(shop.text()).not.toContain(HIDDEN);
    });

    it('warn only the visitor who sends the token', async () => {
        const shop = await openShop([row(), row({ ...TOKEN, action_index: '201' })], { waiting: [{ source: STRANGER }] });
        expect(shop.text()).not.toContain(WAITING);
        pickCurrency('PAYME');
        await settle();
        expectAboveCode(shop, WAITING);
    });
});

describe('a visitor who chooses one dispenser', () => {
    const choose = (index) => fireEvent.click(screen.getByRole('button', { name: `Choose dispenser ${index}` }));
    const amount = () => screen.getByRole('textbox').value;
    const lines = () => reached();
    const older = (kind) => row({ action_index: '100', ...kind });

    it('gets the smallest amount that reaches it, and everything that amount buys', async () => {
        const view = await openShop([older({ get_amount: '0.0001', left: '3', give_tick: 'FIRST' }), row()]);
        choose(200);
        expect(amount()).toBe('0.0013');
        expect(lines()).toEqual([
            'Dispenser #1003 FIRST3 purchases for 0.0003 BTC', 'Dispenser #2001 XCHAIN1 purchase for 0.001 BTC',
        ]);
        expect(result().textContent).toContain('0.0013 BTC is the smallest payment that reaches Dispenser #200. It buys:');
        expect(screen.getByRole('article', { name: 'Dispenser 200' }).className).toMatch(/selected/);
        expect(view.client.read).toHaveBeenCalledTimes(4);
        fireEvent.change(screen.getByRole('textbox'), { target: { value: '0.0012' } });
        expect(result().textContent).not.toMatch(/smallest payment|XCHAIN/);
    });

    it('sets its price alone where nothing comes first, also by a click on the card', async () => {
        await openShop([older({ get_amount: '0.5' }), row(), row({ ...TOKEN, action_index: '201' })]);
        fireEvent.click(screen.getByRole('article', { name: 'Dispenser 100' }));
        expect([amount(), lines().length]).toEqual(['0.5', 1]);
        fireEvent.click(screen.getByRole('article', { name: 'Dispenser 201' }));
        await settle();
        expect(amount()).toBe('3');
        expect(sendMenu().textContent).toBe('PAYME');
        expect(result().textContent).not.toMatch(/smallest|instead/);
        fireEvent.click(within(screen.getByRole('article', { name: 'Dispenser 200' })).getByRole('link', { name: 'XCHAIN' }));
        expect(amount()).toBe('3');
    });

    it.each([
        ['is in dollars', DOLLARS, 'is priced in dollars'],
        ['closes within the hour and is not shown', { expiration: now() + 1800 }, 'may not sell'],
        ['sells to some addresses only', { payment_limits: { ...LIMITS, buyers: ['dispenser'] } }, 'sells only to some addresses'],
    ])('hears that no amount surely reaches it when the one before %s', async (name, kind, doubt) => {
        const view = await openShop([older(kind), row(), row({ action_index: '201' })]);
        choose(200);
        expect(result().textContent).toContain('No exact amount is sure to reach Dispenser #200.');
        expect(result().textContent).toContain(`Dispenser #100`);
        expect(result().textContent).toContain(doubt);
        expect(view.container.querySelector('desc').textContent).toBe('Holds the address only.');
    });

    it('sees what the price buys instead when the way to it is not certain', async () => {
        await openShop([older({ get_amount: '0.0001', left: '2', give_tick: 'FIRST' }), older({ ...DOLLARS, action_index: '101' }), row()]);
        choose(200);
        expect(result().textContent).toContain('No exact amount is sure to reach Dispenser #200. For 0.001 BTC you get this instead:');
        expect(lines()).toEqual(['Dispenser #1002 FIRST2 purchases for 0.0002 BTC']);
    });

    it('enters the amount alone when its price is in dollars', async () => {
        await openShop([row({ action_index: '300' }), row(DOLLARS)]);
        choose(200);
        expect(amount()).toBe('');
        expect(result().textContent).toContain('Dispenser #200 has no fixed price in BTC, so no exact amount can be set.');
    });

    it('never reads that older dispensers are served first', async () => {
        for (const kind of [{}, { get_amount: '0.0001' }, DOLLARS, { expiration: now() + 1800 }]) {
            const view = await openShop([older(kind), row()]);
            expect(view.text()).not.toMatch(/served first|may not reach/);
            cleanup();
        }
    });

    it('has nothing to choose at an address with one dispenser', async () => {
        await openShop([row()]);
        expect(screen.queryByRole('button', { name: /^Choose/ })).toBeNull();
    });
});

describe('dispensers that take payments at another address', () => {
    it.each([['coin', {}], ['dollars', DOLLARS], ['a token', TOKEN]])(
        'are linked without price and address by their owner: %s',
        async (name, price) => {
            const view = await openShop([row({ ...price, left: '2' })], { address: OWNER });
            expectNothingToPay(view, OWNER);
            expect(view.text()).toContain('No dispenser takes payments at this address. It owns 1 open dispenser at another address.');
            expect(screen.getByText('Only 2 left')).toBeTruthy();
            expect(view.text()).not.toMatch(/Price in|In this payment|Choose/);
            expect(screen.getByRole('link', { name: 'View dispenser 200' }).getAttribute('href')).toBe('/BTC/dispenser/200');
        },
    );

    it('stay out of the list of those paid at the address', async () => {
        const view = await openShop([row({ action_index: '9', address: STRANGER, get_amount: '0.7' }), row()]);
        expect(screen.getAllByRole('article').map((node) => node.getAttribute('aria-label'))).toEqual(['Dispenser 200']);
        expect(view.text()).not.toMatch(/0\.7/);
        expect(view.text()).not.toContain(STRANGER);
    });

    it('do not hide that some were not read', async () => {
        const rows = Array.from({ length: 100 }, (_, index) => row({ action_index: String(index + 1) }));
        const view = await openShop(rows, { address: OWNER, total: 130 });
        expect(view.text()).toContain('Only the oldest 100 open dispensers of this address were checked. '
            + 'None of them takes payments here. It owns at least 100 open dispensers at other addresses.');
        expect(view.text()).not.toContain('No dispenser takes payments at this address');
        expectNothingToPay(view, OWNER);
    });
});

describe('the age of the newest block', () => {
    it.each([
        ['absent', {}], ['null', { time: null }], ['0', { time: 0 }], ['no number', { time: 'soon' }], ['not served', null],
    ])('counts as a failed read when it is %s', async (name, network) => {
        for (const openOne of [() => openPage({}, { network }), () => openShop([row()], { network })]) {
            const view = await openOne();
            expect(code(view)).toBeNull();
            expectOnlyNamed(PAY);
            expect(view.text()).not.toMatch(/send exactly/i);
            expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
            cleanup();
        }
    });
});

describe('plain words', () => {
    const NO_PRICE = 'This dispenser has no current price. A payment';

    it('say "may" where a new price can still arrive', async () => {
        const waits = { ...DOLLARS, price_stale: true };
        expect((await openPage(waits)).text()).toContain(`${NO_PRICE} may buy nothing.`);
        cleanup();
        expect((await openShop([row(waits)])).text()).toContain(`${NO_PRICE} may buy nothing.`);
        cleanup();
        expect((await openPage({ get_amount: '0' })).text()).toContain(`${NO_PRICE} would buy nothing.`);
    });

    it('say from which dispensers a payment buys, and how often', async () => {
        const shop = await openShop([row({ action_index: '1' }), row({ get_amount: '0.5' })]);
        const lines = () => reached();
        expect(lines()).toEqual(['Dispenser #11 XCHAIN1 purchase for 0.001 BTC']);
        fireEvent.change(screen.getByRole('textbox'), { target: { value: '0.58' } });
        expect(lines()).toEqual([
            'Dispenser #180 XCHAIN80 purchases for 0.08 BTC', 'Dispenser #2001 XCHAIN1 purchase for 0.5 BTC',
        ]);
        expect(shop.text()).not.toMatch(/trigger/i);
    });

    it('say how a price in a currency is paid', async () => {
        for (const price of [ORACLE, { ...DOLLARS, fiat_code: 'EUR' }]) {
            const shop = await openShop([row(price)]);
            const badge = screen.getByText(price === ORACLE ? 'Price in dollars' : 'Price in EUR').parentElement;
            expect(badge.title)
                .toBe('Paid in BTC. The exact rate counts at the moment of payment. Less may buy nothing.');
            expect(shop.text()).not.toMatch(/oracle rate/i);
            cleanup();
        }
        const page = await openPage({}, { rows: [row(), row({ action_index: '201' })] });
        expect(page.text()).toContain('This address has 2 open dispensers. One payment can buy from more than one.');
    });
});
