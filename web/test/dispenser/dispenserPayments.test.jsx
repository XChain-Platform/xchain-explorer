// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { columnsFor } from '../../src/lists/columns.js';
import { ShopPage } from '../../src/pages/shop/ShopPage.jsx';
import { DispenserHeader } from '../../src/templates/details/DispenserHeader.jsx';
import { tableColumns } from '../../src/templates/ListPage.jsx';
import { configs } from '../../src/templates/lists/dispensers.js';
import { hundred, withOffers } from './offerAnswers.js';
import { expectUnsure } from './paymentPlace.js';

const COIN = 'BTC';
const OWNER = 'bc1q54485h9ntcnv6euhtvrz5ffk3082wkez3ax7xa';
const PAY = 'bc1q2ketcccek4x636xuq27ywexk4sy0e2mg0npv7t';
const RATE_REASON = 'The exact rate counts at the moment of payment. Less may buy nothing.';
const SERVED_FIRST = 'This address has several dispensers, and an older one may take your payment first. '
    + 'The overview shows what an amount buys where that is sure.';
const LIMITED = 'Not everyone may buy here. A list of this dispenser decides who. '
    + 'If your address is not allowed, your payment buys nothing and is not returned.';
const CANCELLING = 'This dispenser is closing. A payment confirmed after it closes buys nothing.';
const WAITING = 'Waiting payments may take what is left. A payment after that buys nothing.';

function dispenser(overrides = {}) {
    return {
        action: 'DISPENSER',
        action_index: '151064',
        block_index: '982564',
        current_expiration: 4102444800,
        payment_limits: { blocked_by: null, changing: false, buyers: [] },
        fiat_amount: null,
        fiat_code: null,
        get_amount: '0.00001',
        get_coin: 'BTC',
        get_tick: null,
        give_amount: '1',
        give_coin: 'BTC',
        give_escrow: '5',
        give_ownership: 0,
        give_tick: 'XCHAIN',
        oracle_address: null,
        price_stale: false,
        source: OWNER,
        status: 'valid',
        ...overrides,
    };
}

function row(overrides = {}) {
    return dispenser({
        address: PAY, current_status: 'open', escrow_remaining: '5', ...overrides,
    });
}

function detail(overrides = {}) {
    return dispenser({
        get_address: PAY, state: { status: 'open', give_remaining: '5' }, ...overrides,
    });
}

const DOLLARS = Object.freeze({ fiat_amount: '5.00', fiat_code: 'USD', get_amount: '0' });
const ORACLE = Object.freeze({
    fiat_amount: null, fiat_code: 'USD', get_amount: '0', oracle_address: OWNER,
});

function clientFor(rows, { usd = '50000', total = rows.length, pending = 0 } = {}) {
    return {
        read: vi.fn(withOffers((endpoint) => Promise.resolve({
            addressDispensers: { data: rows, total }, token: { info: { decimals: 18 } },
        }[endpoint] ?? { data: [], total: pending }))),
        readNetwork: vi.fn(() => Promise.resolve({
            coin: { price: usd ? { usd } : {} }, network: { time: Math.floor(Date.now() / 1000) },
        })),
    };
}

async function openHeader(data, rows = [row(data)], options = {}) {
    const client = clientFor(rows, options);
    const view = render(<DispenserHeader data={data} coin={COIN} client={client} />);
    if (data.action === 'DISPENSER') {
        await waitFor(() => expect(view.container.textContent).not.toMatch(/Loading|has – open/));
    }
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    return { ...view, client, text: () => view.container.textContent };
}

async function openShop(rows, { address = PAY, ...options } = {}) {
    const client = clientFor(rows, options);
    const view = render(<ShopPage coin={COIN} id={address} client={client} />);
    await waitFor(() => expect(view.container.textContent).not.toContain('Loading'));
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    return { ...view, client, text: () => view.container.textContent };
}

const result = () => screen.getByRole('region', { name: 'What the payment buys' });

function expectNoPayment({ container }) {
    expect(container.querySelector('svg[role="img"]')).toBeNull();
    expect(container.textContent).not.toMatch(/send exactly/i);
    expect(screen.queryByRole('textbox')).toBeNull();
}

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe('a dispenser priced in dollars', () => {
    it.each([['0'], [null], ['0.5']])(
        'shows its dollars and about how much coin, with %s stored as coin amount',
        async (stored) => {
            const view = await openHeader(detail({ ...DOLLARS, get_amount: stored }));
            expect(screen.getByText('5 USD')).toBeTruthy();
            expect(screen.getByText('about 0.0001 BTC')).toBeTruthy();
            expect(screen.getByText(RATE_REASON)).toBeTruthy();
            expect(view.text()).not.toMatch(/send exactly/i);
            expect(view.text()).not.toMatch(/(?:^|[^\d.])0(?:\.5)? BTC|– BTC/);
            expect(screen.getByRole('img', { name: 'Payment address QR code' })).toBeTruthy();
        },
    );

    it('rounds the coin amount up, so that it covers the price at the shown rate', async () => {
        await openHeader(detail(DOLLARS), undefined, { usd: '49088.70000000' });
        expect(screen.getByText('about 0.00010186 BTC')).toBeTruthy();
    });

    it.each([
        ['the rate is unknown', DOLLARS, { usd: null }],
        ['the price is in another currency', { ...DOLLARS, fiat_code: 'EUR' }, {}],
    ])('names no coin amount when %s', async (name, price, options) => {
        const view = await openHeader(detail(price), undefined, options);
        expect(screen.getByText(`5 ${price.fiat_code}`)).toBeTruthy();
        expect(screen.getByText(`Paid in BTC. ${RATE_REASON}`)).toBeTruthy();
        expect(view.text()).not.toMatch(/about|send exactly|\d BTC/i);
    });

    it('names no coin amount while the rate cannot be read', async () => {
        const client = clientFor([row(DOLLARS)]);
        client.readNetwork = vi.fn(() => Promise.reject(new Error('offline')));
        const { container } = render(
            <DispenserHeader data={detail(DOLLARS)} coin={COIN} client={client} />,
        );
        await screen.findByRole('button', { name: 'Try again' });
        expect(container.textContent).not.toMatch(/about|send exactly|\d BTC/i);
        expectNoPayment({ container });
        expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    });

    it.each([[null], ['5.00']])('names no amount for a price set by an oracle (%s stored)', async (stored) => {
        const view = await openHeader(detail({ ...ORACLE, fiat_amount: stored }));
        expect(screen.getByText('Oracle price in USD')).toBeTruthy();
        expect(view.text()).not.toMatch(/about|send exactly|\d BTC|5 USD/i);
    });

    it('claims no coin earnings', async () => {
        const view = await openHeader(detail({
            ...DOLLARS, state: { status: 'open', give_remaining: '2' },
        }));
        expect(view.text()).toMatch(/earned –$|earned –[^ ]/);
    });

    it('shows its price on the card of the overview', async () => {
        const view = await openShop([row(DOLLARS), row({ ...ORACLE, action_index: '2' })]);
        const card = within(screen.getByRole('article', { name: 'Dispenser 151064' }));
        expect(card.getByText('5.00 USD')).toBeTruthy();
        expect(card.getByText('about 0.0001 BTC now')).toBeTruthy();
        expect(screen.getByText('Set by an oracle')).toBeTruthy();
        expect(screen.getAllByText('Price in dollars')).toHaveLength(2);
        expect(view.text()).not.toMatch(/(?:^|[^\d.])0 BTC|null|undefined/);
    });

    it.each([1, 200, 900])('needs the same few reads with %i of them', async (count) => {
        const rows = Array.from({ length: count }, (_, index) => row({
            ...DOLLARS, action_index: String(index + 1),
        }));
        const shop = await openShop(rows);
        // Beyond a full answer one more read looks for a fixed price.
        expect([shop.client.read, shop.client.readNetwork].map(({ mock }) => mock.calls.length)).toEqual([count > 100 ? 5 : 4, 1]);
        cleanup();
        const header = await openHeader(detail(DOLLARS), rows);
        expect([header.client.read, header.client.readNetwork].map(({ mock }) => mock.calls.length)).toEqual([2, 1]);
        cleanup();
        const fixed = await openHeader(detail(), rows);
        expect([fixed.client.read, fixed.client.readNetwork].map(({ mock }) => mock.calls.length)).toEqual([2, 1]);
    });
});

describe('the calculator and dispensers it cannot calculate', () => {
    it.each([['rate', 'is priced in dollars', DOLLARS], ['price', 'has an oracle price', ORACLE]])(
        'does not say that a payment buys nothing because of a %s when one %s',
        async (what, doubt, price) => {
            const view = await openShop([row(price)]);
            const words = `It depends on the ${what} when your payment arrives: Dispenser #151064 ${doubt}. `
                + 'A payment below its price buys nothing there and is not returned.';
            const aside = 'What you get is open, as said above.';
            expect(result().textContent).toBe(`You getEnter how much BTC you want to send.${words}${aside}`);
            fireEvent.change(screen.getByRole('textbox'), { target: { value: '1' } });
            expect(result().textContent).toBe(`You get${words}${aside}`);
            expectUnsure(PAY);
            expect(within(result()).queryByRole('list')).toBeNull();
            fireEvent.change(screen.getByRole('textbox'), { target: { value: '' } });
            expect(view.text()).not.toMatch(/(?:^|[^\d.])0 BTC/);
            expect(screen.getByRole('textbox').value).toBe('');
        },
    );

    it('calculates an older dispenser exactly and says where the calculation ends', async () => {
        const view = await openShop([
            row({ action_index: '1', get_amount: '0.5' }),
            row({ ...DOLLARS, action_index: '2', get_amount: '0.000001' }),
        ]);
        expect(screen.getByRole('textbox').value).toBe('0.5');
        expect(result().textContent).toMatch(/Dispenser #11 XCHAIN1 purchase for 0\.5 BTC1 dispenser0\.5 BTC$/);
        fireEvent.change(screen.getByRole('textbox'), { target: { value: '0.6' } });
        expect(view.text()).toContain('The rest depends on the rate when your payment arrives: Dispenser #2 is priced in dollars.');
    });

    it('calculates a token price with more decimals than a coin has', async () => {
        const view = await openShop([row({ get_tick: 'FINE', get_amount: '0.0000000012' })]);
        expect(screen.getByRole('textbox').value).toBe('0.0000000012');
        expect(view.text()).toContain('1 purchase for 0.0000000012 FINE');
    });

    it('names another currency by its code', async () => {
        const view = await openShop([row({ ...DOLLARS, fiat_code: 'EUR' })]);
        fireEvent.change(screen.getByRole('textbox'), { target: { value: '1' } });
        expect(view.text()).toContain('Dispenser #151064 is priced in EUR.');
    });

    it.each([
        ['0', 'Not enough for a purchase yet. It starts at 0.00001 BTC.'],
        ['0.00000999', 'Not enough for a purchase yet. It starts at 0.00001 BTC.'],
        ['', 'Enter how much BTC you want to send.'],
        ['0,5', 'Write the amount as a number with a point, such as 0.5.'],
        ['0.0010000001', 'BTC has at most 8 decimals.'],
    ])('says what is missing for %j and offers the smallest amount', async (typed, words) => {
        await openShop([row({ get_amount: '0.5' }), row({ action_index: '151065' })]);
        fireEvent.change(screen.getByRole('textbox'), { target: { value: typed } });
        expect(result().textContent).toBe(`You get${words}`);
        fireEvent.click(screen.getByRole('button', { name: 'Use 0.00001 BTC' }));
        expect(screen.getByRole('textbox').value).toBe('0.00001');
        expect(result().textContent).toContain('Dispenser #1510651 XCHAIN1 purchase for 0.00001 BTC');
    });
});

describe('the count of open dispensers', () => {
    it.each([
        [0, 'This address has no open dispensers.'],
        [1, 'This address has 1 open dispenser.'],
        [2, 'This address has 2 open dispensers. One payment can buy from more than one.'],
    ])('says it in words for %i', async (count, words) => {
        const rows = Array.from({ length: count }, (_, index) => row({ action_index: String(200000 + index) }));
        await openHeader(detail({ state: { status: 'expired', give_remaining: '0' } }), rows);
        expect(screen.getByText(words)).toBeTruthy();
    });
});

describe('a payment that would bring nothing', () => {
    it.each([['ORDER'], ['SWAP'], ['DISPENSER_EDIT'], ['SEND']])(
        'is not asked for when a typed number belongs to %s',
        async (action) => {
            const view = await openHeader(detail({ action }), []);
            expectNoPayment(view);
            expect(screen.getByRole('heading', { level: 1, name: 'Number 151064 is not a dispenser' })).toBeTruthy();
            expect(screen.getByRole('link', { name: 'View transaction' }).getAttribute('href'))
                .toBe('/BTC/action/151064');
            expect(view.client.read).not.toHaveBeenCalled();
        },
    );

    it.each([['0'], [null], ['']])('is not asked for without a usable price (%s)', async (amount) => {
        const view = await openHeader(detail({ get_amount: amount }), []);
        expectNoPayment(view);
        expect(view.text()).toContain('This dispenser has no current price. A payment would buy nothing.');
    });

    it('is not asked for after the expiration time, before the chain has closed the dispenser', async () => {
        const now = Math.floor(Date.now() / 1000);
        const state = { status: 'open', give_remaining: '5' };
        const over = await openHeader(detail({ state: { ...state, expiration: String(now - 1) } }), []);
        expectNoPayment(over);
        expect(over.text()).toContain('This dispenser is expired.');
        cleanup();
        await openHeader(detail({ state: { ...state, expiration: String(now + 7200) } }));
        expect(screen.getByText('Send exactly')).toBeTruthy();
    });

    it('is not asked for with an amount cut short', async () => {
        await openHeader(detail({ get_tick: 'FINE', get_amount: '0.123456789012345678' }));
        expect(screen.getByText('0.123456789012345678 FINE')).toBeTruthy();
    });

    it.each([
        ['as cheap', { get_amount: '0.00001' }, true],
        ['cheaper', { get_amount: '0.000001' }, true],
        ['priced in dollars', DOLLARS, true],
        ['dearer', { get_amount: '0.5' }, false],
        ['paid in a token', { get_tick: 'PAYME', get_amount: '0.000001' }, false],
        ['empty', { escrow_remaining: '0' }, false],
        ['paid at another address', { address: OWNER }, false],
        ['newer', { action_index: '151065' }, false],
    ])('is not called exact when an older dispenser there is %s', async (name, other, warns) => {
        const view = await openHeader(detail(), [row({ action_index: '9', ...other }), row()]);
        expect(view.text().includes(SERVED_FIRST)).toBe(warns);
        expect(screen.queryByText('Send exactly') === null).toBe(warns);
        expect(screen.queryByRole('link', { name: 'See what you get' })?.getAttribute('href') ?? null)
            .toBe(warns ? `/BTC/shop/${PAY}` : null);
        // Leads to the overview once, not twice.
        expect(screen.queryByRole('link', { name: 'See everything for sale at this address' }) === null).toBe(warns);
        if (warns) expect(view.text()).not.toContain('One payment can buy from more than one.');
    });

    it('says when the seller limits who may buy', async () => {
        const limits = { blocked_by: null, changing: false, buyers: ['dispenser'] };
        await openHeader(detail({ payment_limits: limits }));
        expect(screen.getByText(LIMITED)).toBeTruthy();
        cleanup();
        const open = await openHeader(detail({
            state: { status: 'open', give_remaining: '5', allow_list: '0', block_list: '0' },
        }));
        expect(open.text()).not.toContain('Not everyone');
    });

    it('says when the dispenser is closing', async () => {
        const view = await openHeader(
            detail({ state: { status: 'cancelling', give_remaining: '5' } }), [row({ current_status: 'cancelling' })],
        );
        expect(view.text()).toContain(CANCELLING);
        cleanup();
        await openShop([row({ current_status: 'cancelling' })]);
        expect(screen.getAllByText('Closing').map((node) => node.parentElement.title))
            .toEqual([CANCELLING, CANCELLING]);
        expect(within(result()).getByText('Closing')).toBeTruthy();
    });

    it.each([[0, false], [1, true], [5, true]])('says that %i waiting payments may take the rest', async (pending, warns) => {
        const view = await openHeader(detail({ get_tick: 'PAYME' }), undefined, { pending });
        expect(view.text().includes(WAITING)).toBe(warns);
    });

    it('shows the address as the chain writes it, not as it was typed', async () => {
        const typed = `${PAY.slice(0, 8)}${PAY.slice(8).toUpperCase()}`;
        const view = await openShop([row()], { address: typed });
        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(PAY);
        expect(view.text()).not.toContain(typed);
    });
});

describe('an address with more dispensers than one read holds', () => {
    const MANY = { total: 101 };

    it('says that newer ones are missing', async () => {
        const rows = hundred([row()], (index) => row({ action_index: String(151065 + index), get_amount: '0.5' }));
        const view = await openShop(rows, MANY);
        expect(view.text()).toContain('101 dispensers');
        fireEvent.change(screen.getByRole('textbox'), { target: { value: '0.00000001' } });
        expect(result().textContent).toBe('You getThis amount can reach dispensers after the 100 oldest ones that take BTC. '
            + 'What it buys there cannot be shown here.');
        expect(screen.getByRole('button', { name: 'Use 0.00001 BTC' })).toBeTruthy();
        cleanup();
        expect((await openShop([row()])).text()).not.toContain('100 oldest');
    });

    it('does not claim that nothing is for sale', async () => {
        const view = await openShop([row({ current_status: 'expired' })], MANY);
        expect(view.text()).toContain('Only the oldest 100 open dispensers of this address were checked. None of them takes payments here.');
        expectNoPayment(view);
    });

    it('offers no payment to one it did not hold, and does not call the count complete', async () => {
        const view = await openHeader(detail(), [row({ action_index: '5' })], MANY);
        expect(view.text()).toContain('This address has at least 1 open dispenser.');
        expect(view.text()).toContain('Only the oldest 100 are checked here and this one is newer');
        expectNoPayment(view);
        cleanup();
        const old = await openHeader(detail(), [], MANY);
        expect(old.text()).toContain('This address has more dispensers than could be checked.');
    });
});

describe('the leaderboard of the dispensers page', () => {
    it('may shrink to the width of a phone, and only there', () => {
        const css = readFileSync('web/src/parts/landing/leaderboard.module.css', 'utf8');
        const [wide, narrow] = css.split('@media (max-width: 899px)');
        const shrinks = /\.root\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\)/;
        expect(narrow).toMatch(shrinks);
        expect(wide).not.toMatch(shrinks);
    });
});

describe('the part of a payment that buys nothing', () => {
    const LABEL = /buys nothing more and is not returned\./;

    function send(value) {
        fireEvent.change(screen.getByRole('textbox'), { target: { value } });
    }

    it.each([
        ['the coin', {}, '0.001', '0.00095 BTC'],
        ['a token', { get_tick: 'FINE', get_amount: '2' }, '11', '1 FINE'],
    ])('is named as not returned when paid in %s', async (name, price, typed, left) => {
        const view = await openShop([row(price)]);
        send(typed);
        // Once above the code for a phone, once in the receipt for a wide screen.
        expect(screen.getAllByText(LABEL).map(({ textContent }) => textContent))
            .toEqual(Array(2).fill(`${left} of it buys nothing more and is not returned.`));
        const [above] = screen.getAllByText(LABEL);
        expect(above.compareDocumentPosition(screen.getByRole('img', { name: 'Payment address QR code' }))
            & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(view.text()).not.toContain('Change');
    });

    it('stands out as a warning', async () => {
        await openShop([row()]);
        send('0.001');
        expect(within(result()).getByText(LABEL).className).toContain('overpaid');
        const css = readFileSync('web/src/pages/shop/receipt.module.css', 'utf8');
        const rule = css.match(/\n\.overpaid \{([^}]*)\}/)?.[1] ?? '';
        expect(rule).toContain('color: var(--xc-warning-text)');
        expect(rule).toContain('background: var(--xc-warning-bg)');
    });

    it('is absent when nothing is left over', async () => {
        const view = await openShop([row()]);
        send('0.00005');
        expect(screen.queryByText(LABEL)).toBeNull();
        expect(view.text()).not.toContain('Change');
    });

    it('is not claimed while a dispenser is left out of the calculation', async () => {
        const view = await openShop([row({ action_index: '1' }), row({ ...DOLLARS, action_index: '2' })]);
        send('0.001');
        expect(view.text()).toContain('The rest depends on the rate');
        expect(screen.queryByText(LABEL)).toBeNull();
        expect(view.text()).not.toContain('Change');
    });
});

const LISTS = [
    ['the list of one chain', () => configs.find(({ path }) => path === 'dispensers').columns, '0.00001 BTC'],
    ['the list of all chains', () => tableColumns(
        configs.find(({ path }) => path === 'dispensers').columns, { multiChain: true },
    ), '0.00001 BTC'],
    ['the address tab', () => columnsFor('address', 'dispensers'), '0.00001 BTC'],
    ['the token tab', () => columnsFor('token', 'dispensers'), '0.00001'],
];

describe.each(LISTS)('the price in %s', (name, columns, fixed) => {
    function cost(data) {
        const column = columns().find(({ label }) => label === 'Cost');
        const { container } = render(<div>{column.render(data, 0, { coin: COIN })}</div>);
        const text = container.textContent;
        cleanup();
        return text;
    }

    it.each([
        ['dollars', DOLLARS, '5 USD'],
        ['another currency', { ...DOLLARS, fiat_code: 'EUR' }, '5 EUR'],
        ['an oracle price', ORACLE, 'Oracle price in USD'],
    ])('names %s and no coin amount', (kind, price, words) => {
        expect(cost(row({ ...price, coin: COIN }))).toBe(words);
    });

    it('keeps a coin price as it was', () => {
        expect(cost(row({ coin: COIN }))).toBe(fixed);
    });
});
