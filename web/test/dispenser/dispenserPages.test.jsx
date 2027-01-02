// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { columnsFor } from '../../src/lists/columns.js';
import { ActionPage } from '../../src/pages/action/ActionPage.jsx';
import { AddressPage } from '../../src/pages/address/AddressPage.jsx';
import { addressPendingColumns } from '../../src/pages/address/addressPendingColumns.jsx';
import { DispenserLeaderboard } from '../../src/pages/dispensers/DispenserLeaderboard.jsx';
import { ShopPage } from '../../src/pages/shop/ShopPage.jsx';
import { DataTable } from '../../src/parts/DataTable.jsx';
import { DispenserHeader } from '../../src/templates/details/DispenserHeader.jsx';
import { ListPage } from '../../src/templates/ListPage.jsx';
import { configs } from '../../src/templates/lists/dispensers.js';
import { withOffers } from './offerAnswers.js';

const CHAINS = [
    {
        coin: 'BTC',
        owner: 'bc1q54485h9ntcnv6euhtvrz5ffk3082wkez3ax7xa',
        pay: 'bc1q2ketcccek4x636xuq27ywexk4sy0e2mg0npv7t',
    },
    {
        coin: 'LTC',
        owner: 'LVuDpNCSSj6pQ7t9Pv6d6sUkLKoqDEVUnJ',
        pay: 'ltc1qw508d6qejxtdg4y5r3zarvary0c5xw7kgmn4n9',
    },
    {
        coin: 'DOGE',
        owner: 'DH5yaieqoZN36fDVciNyRueRGvGLR3mr7L',
        pay: 'DBXu2kgc3xtvCUWFcxFE3r9hEYgmuaaCyD',
    },
];
const [{ coin: COIN, owner: OWNER, pay: PAY }] = CHAINS;
const OLD_WORDS = /\b(?:machines?|vend(?:s|ing)?)\b/i;

function dispenser(overrides = {}) {
    return {
        action: 'DISPENSER',
        action_format: 0,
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
        give_escrow: '1',
        give_ownership: 0,
        give_tick: 'XCHAIN',
        price_stale: false,
        source: OWNER,
        status: 'valid',
        timestamp: '1798774309',
        tx_hash: '4e38d3992f18eaf5bfe13f74909e33d8fbebccd3cba8f4c44e7eebd63abb1805',
        ...overrides,
    };
}

function row(overrides = {}) {
    return dispenser({
        address: PAY, current_status: 'open', escrow_remaining: '1', ...overrides,
    });
}

function detail(overrides = {}) {
    return dispenser({
        get_address: PAY, state: { status: 'open', give_remaining: '1' }, ...overrides,
    });
}

function body(rows) {
    return { data: rows, total: rows.length };
}

function shopClient(rows) {
    return {
        read: vi.fn(withOffers((endpoint) => Promise.resolve({
            addressDispensers: body(rows), token: { info: { decimals: 8 } },
        }[endpoint] ?? body([])))),
        readNetwork: vi.fn(() => Promise.resolve({ coin: {}, network: { time: Math.floor(Date.now() / 1000) } })),
    };
}

function headerClient(rows) {
    return {
        read: vi.fn(withOffers((endpoint) => Promise.resolve({
            addressDispensers: body(rows), token: { info: { decimals: 8 } },
        }[endpoint] ?? body([])))),
        readNetwork: vi.fn(() => Promise.resolve({ coin: {}, network: { time: Math.floor(Date.now() / 1000) } })),
    };
}

async function openShop(rows, address, coin = COIN) {
    const client = shopClient(rows);
    const view = render(<ShopPage coin={coin} id={address} client={client} />);
    await waitFor(() => expect(view.container.textContent).not.toContain('Loading'));
    return { ...view, client };
}

async function openHeader(data, rows, coin = COIN) {
    const client = headerClient(rows);
    const view = render(<DispenserHeader data={data} coin={coin} client={client} />);
    await waitFor(() => expect(view.container.textContent).not.toContain('Loading'));
    return { ...view, client };
}

function link(name) {
    return screen.getByRole('link', { name }).getAttribute('href');
}

const result = () => screen.getByRole('region', { name: 'What the payment buys' });

function expectNoPayment(container) {
    expect(container.querySelector('svg[role="img"]')).toBeNull();
    expect(container.textContent).not.toMatch(/send exactly/i);
    expect(container.textContent).not.toMatch(/send \S+ to this address/i);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(container.textContent).not.toMatch(/receipt/i);
}

// Collects what is read or heard: text, labels, titles and alternative texts.
function spoken(container) {
    const labels = [...container.querySelectorAll('[aria-label],[title],[alt],[placeholder]')]
        .flatMap((node) => ['aria-label', 'title', 'alt', 'placeholder']
            .map((name) => node.getAttribute(name) ?? ''));
    return [container.textContent, ...labels].join('\n');
}

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe('View in lists of dispensers', () => {
    const invalid = row({ action_index: '7', status: 'invalid: give_escrow', current_status: null });

    function viewLinks(columns) {
        const { container } = render(
            <DataTable columns={columns} context={{ coin: COIN }} rows={[row(), invalid]} />,
        );
        return [...container.querySelectorAll('tbody tr')]
            .map((line) => line.querySelector('td:last-child a').getAttribute('href'));
    }

    it.each([
        ['address tab', () => columnsFor('address', 'dispensers')],
        ['address tab with waiting actions', () => addressPendingColumns('dispensers')],
        ['token tab', () => columnsFor('token', 'dispensers')],
    ])('opens the dispenser from the %s', (name, columns) => {
        expect(viewLinks(columns())).toEqual(['/BTC/dispenser/151064', '/BTC/action/7']);
    });

    function renderList(path, rows) {
        return render(
            <ListPage
                coin={COIN}
                network="mainnet"
                path={path}
                client={{ read: vi.fn(withOffers()).mockResolvedValue(body(rows)) }}
                pageConfig={configs.find((entry) => entry.path === path)}
            />,
        );
    }

    it('opens the dispenser from the landing list', async () => {
        renderList('dispensers', [row(), invalid]);
        const table = await screen.findByRole('table');
        const hrefs = [...table.querySelectorAll('tbody tr')]
            .map((line) => line.querySelector('td:last-child a').getAttribute('href'));
        expect(hrefs).toEqual(['/BTC/dispenser/151064', '/BTC/action/7']);
    });

    it.each(['dispenser_edits', 'dispenser_closes', 'dispenser_cancels', 'dispenser_expires'])(
        'keeps View on the event in %s and links its dispenser',
        async (path) => {
            const event = row({ action_index: '900', dispenser_action_index: '151064' });
            renderList(path, [event, { ...event, action_index: '901', status: 'invalid: dispenser' }]);
            const table = await screen.findByRole('table');
            const hrefs = [...table.querySelectorAll('tbody tr')].map((line) => (
                [...line.querySelectorAll('a')].map((node) => node.getAttribute('href'))
            ));
            expect(hrefs[0]).toContain('/BTC/dispenser/151064');
            expect(hrefs[0].at(-1)).toBe('/BTC/action/900');
            expect(hrefs[1]).toContain('/BTC/action/151064');
            expect(hrefs[1].at(-1)).toBe('/BTC/action/901');
        },
    );

    it('keeps View on the payment in the list of dispenses', async () => {
        renderList('dispenses', [row({ action_index: '900', destination: OWNER })]);
        const table = await screen.findByRole('table');
        const links = [...table.querySelectorAll('tbody tr a')];
        expect(links.at(-1).getAttribute('href')).toBe('/BTC/action/900');
    });

    it('keeps an invalid dispenser of the leaderboard on its transaction', () => {
        const entry = (index, status) => ({
            ...row({ action_index: index, give_tick: `T${index}` }), coin: COIN, status, dispenses: 1,
        });
        const rows = [entry('1', 'open'), entry('2', 'invalid')];
        const windows = { '24h': rows, '7d': rows, all: rows };
        render(<DispenserLeaderboard
            leaderboard={{ trending: windows, new: windows, expiring: rows }}
        />);
        const first = (name) => screen.getAllByRole('link', { name })[0].getAttribute('href');
        expect(first('T1')).toBe('/BTC/dispenser/1');
        expect(first('T2')).toBe('/BTC/action/2');
    });
});

describe('buttons between a dispenser and its transaction', () => {
    it('leads from the dispenser page to its transaction', async () => {
        await openHeader(detail(), [row()]);
        expect(link('View transaction')).toBe('/BTC/action/151064');
        expect(link('See everything for sale at this address')).toBe(`/BTC/shop/${PAY}`);
    });

    it.each([
        ['a valid dispenser', detail(), true],
        ['a refused dispenser', detail({ status: 'invalid: give_escrow', state: null }), false],
        ['a dispense', detail({ action: 'DISPENSE' }), false],
    ])('offers the dispenser page on %s: %#', async (name, data, offered) => {
        const client = {
            read: vi.fn(withOffers((endpoint) => Promise.resolve(endpoint === 'action' ? data : body([])))),
            readCount: vi.fn(() => Promise.resolve({ total: 0 })),
        };
        render(<ActionPage coin={COIN} id="151064" client={client} />);
        await screen.findByRole('heading', { level: 1 });
        const button = screen.queryByRole('link', { name: 'View dispenser' });
        expect(button?.getAttribute('href') ?? null).toBe(offered ? '/BTC/dispenser/151064' : null);
    });
});

describe('button on the address page', () => {
    function addressClient(rows) {
        return {
            read: vi.fn(withOffers((endpoint, params) => {
                if (endpoint === 'address') return Promise.resolve({ address: params.QUERY });
                return Promise.resolve(endpoint === 'addressDispensers' ? body(rows) : body([]));
            })),
            readNetwork: vi.fn(() => Promise.resolve({ coin: { name: 'Bitcoin' }, network: { time: 1 } })),
            readCount: vi.fn(() => Promise.resolve({ total: 0 })),
        };
    }

    it.each(CHAINS)('leads to the overview only where $coin payments count', async (chain) => {
        const rows = [row({ address: chain.pay, source: chain.owner, get_coin: chain.coin })];
        render(<AddressPage coin={chain.coin} id={chain.pay} client={addressClient(rows)} />);
        expect((await screen.findByRole('link', { name: 'Dispensers at this address' }))
            .getAttribute('href')).toBe(`/${chain.coin}/shop/${chain.pay}`);
        cleanup();

        const client = addressClient(rows);
        const view = render(<AddressPage coin={chain.coin} id={chain.owner} client={client} />);
        await screen.findByRole('heading', { name: chain.owner });
        await waitFor(() => expect(client.read.mock.calls.filter(([endpoint]) => (
            endpoint === 'addressDispensers'
        ))).toHaveLength(1));
        await new Promise((resolve) => { setTimeout(resolve, 0); });
        expect(view.container.querySelector('a[href*="/shop/"]')).toBeNull();
    });

    it('offers nothing when every dispenser there is finished', async () => {
        const client = addressClient([row({ current_status: 'expired' })]);
        const view = render(<AddressPage coin={COIN} id={PAY} client={client} />);
        await screen.findByRole('heading', { name: PAY });
        await waitFor(() => expect(client.read.mock.calls.some(([endpoint]) => (
            endpoint === 'addressDispensers'
        ))).toBe(true));
        await new Promise((resolve) => { setTimeout(resolve, 0); });
        expect(view.container.querySelector('a[href*="/shop/"]')).toBeNull();
    });
});

describe('where the overview asks for a payment', () => {
    it.each(CHAINS)('never asks for one at the owner address on $coin', async (chain) => {
        const other = `${chain.pay.slice(0, -1)}8`;
        const base = { source: chain.owner, get_coin: chain.coin };
        const { container } = await openShop([
            row({ ...base, address: chain.pay }),
            row({ ...base, address: other, action_index: '151070' }),
        ], chain.owner, chain.coin);

        expectNoPayment(container);
        expect(container.textContent).toContain(
            'No dispenser takes payments at this address. It owns 2 open dispensers at other addresses.',
        );
        expect(link('View dispenser 151064')).toBe(`/${chain.coin}/dispenser/151064`);
        expect(link('View dispenser 151070')).toBe(`/${chain.coin}/dispenser/151070`);
        expect(container.textContent).not.toContain(chain.pay);
    });

    it('speaks of one dispenser at another address', async () => {
        const { container } = await openShop([row()], OWNER);
        expect(container.textContent).toContain('It owns 1 open dispenser at another address.');
    });

    it('counts only the dispensers paid at the address when it also owns others', async () => {
        const { container } = await openShop([
            row({ action_index: '10', give_tick: 'AWAY', address: PAY, get_amount: '0.00000001' }),
            row({ action_index: '20', give_tick: 'HERE', address: OWNER, get_amount: '0.5' }),
        ], OWNER);

        expect(container.textContent).toContain('Open1 dispenser');
        expect(screen.getByRole('textbox').value).toBe('0.5');
        expect(within(result()).getAllByText('1 HERE')).toHaveLength(2);
        expect(result().textContent).not.toContain('AWAY');
        expect(container.textContent).not.toContain('AWAY');
    });

    it('asks for the token a dispenser takes, and leaves out another blockchain', async () => {
        const { container } = await openShop([
            row({ action_index: '1', get_tick: 'PAYME', get_amount: '3' }),
            row({ action_index: '2', get_coin: 'LTC' }),
        ], PAY);
        expect(screen.getByText('Send the token PAYME, not BTC.')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'What to send: PAYME' })).toBeTruthy();
        expect(screen.getByRole('article', { name: 'Dispenser 2' }).textContent).toContain('Not for sale now');
        expect(screen.queryByRole('button', { name: 'Choose dispenser 2' })).toBeNull();
    });

    it('leaves out a dispenser that is used up and one that never opened', async () => {
        const { container } = await openShop([
            row({ action_index: '2', escrow_remaining: '0' }),
            row({ action_index: '3', status: 'invalid: give_escrow' }),
        ], PAY);
        expectNoPayment(container);
        expect(screen.getByRole('heading', { name: 'No open dispensers' })).toBeTruthy();
    });

    it('sells an ownership once', async () => {
        const { container } = await openShop([
            row({ give_ownership: 1, give_amount: null, give_escrow: null, escrow_remaining: null }),
        ], PAY);
        expect(container.textContent).toContain('Ownership of XCHAINDispenser #151064');
        expect(within(result()).getAllByText('Ownership of XCHAIN')).toHaveLength(2);
        expect(result().textContent).toContain('1 purchase for 0.00001 BTC');
        expect(container.textContent).not.toMatch(/null|undefined/);
    });

    it('says when a payment buys nothing', async () => {
        await openShop([row()], PAY);
        fireEvent.change(screen.getByRole('textbox'), { target: { value: '0' } });
        expect(result().textContent).toContain('Not enough for a purchase yet. It starts at 0.00001 BTC.');
    });
});

describe('a dispenser page and its payment', () => {
    it('counts only open dispensers paid at the address, whatever else it owns', async () => {
        const { container } = await openHeader(detail(), [
            row(),
            row({ action_index: '2', address: OWNER, source: PAY }),
            row({ action_index: '3', current_status: 'expired' }),
        ]);
        expect(container.textContent).toContain('This address has 1 open dispenser.');
        expect(container.textContent).not.toContain('One payment can');
    });

    it('asks for the token when the price is a token', async () => {
        const { container } = await openHeader(
            detail({ get_tick: 'PAYME', get_amount: '3' }), [row({ get_tick: 'PAYME', get_amount: '3' })],
        );
        expect(screen.getByText('Send exactly')).toBeTruthy();
        expect(screen.getByText('3 PAYME')).toBeTruthy();
        expect(container.textContent).not.toContain('3 BTC');
    });

    it.each([
        ['expired', { state: { status: 'expired', give_remaining: '0' } }, 'This dispenser is expired.'],
        ['cancelled', { state: { status: 'cancelled', give_remaining: '0' } }, 'This dispenser is cancelled.'],
        ['empty', { state: { status: 'empty', give_remaining: '0' } }, 'This dispenser is empty.'],
        ['complete', { state: { status: 'complete', give_remaining: '0' } }, 'This dispenser is closed.'],
        ['open without stock', { state: { status: 'open', give_remaining: '0' } }, 'This dispenser is empty.'],
        ['invalid', { status: 'invalid: give_escrow', state: null }, 'This dispenser never opened.'],
        ['without a price', { price_stale: true }, 'This dispenser has no current price.'],
        ['paid elsewhere', { get_coin: 'LTC' }, 'This dispenser takes no payments on this blockchain.'],
    ])('invites no payment when %s', async (name, overrides, reason) => {
        const { container } = await openHeader(detail(overrides), []);
        expectNoPayment(container);
        expect(screen.getByText('Not for sale')).toBeTruthy();
        expect(screen.queryByRole('link', { name: 'See everything for sale at this address' })).toBeNull();
        expect(link('View transaction')).toBe('/BTC/action/151064');
        expect(container.textContent).toContain(`${reason} A payment would buy nothing.`);
        expect(container.textContent).not.toMatch(/null|undefined|NaN/);
    });

    it('still takes payments while a cancellation waits', async () => {
        await openHeader(detail({ state: { status: 'cancelling', give_remaining: '1' } }), [row()]);
        expect(screen.getByText('Send exactly')).toBeTruthy();
    });
});

describe('words for a dispenser', () => {
    it('names its number once, at the top', async () => {
        const { container } = await openHeader(detail(), [row()]);
        expect(container.textContent.match(/151064/g)).toHaveLength(1);
        expect(screen.getByRole('heading', { level: 1, name: 'Dispenser #151064' })).toBeTruthy();
        expect(container.textContent).toContain('Opened block 982,564');
        expect(container.textContent).toContain('1 XCHAIN per purchase');
    });

    it.each([[0, '0 purchases left'], [1, '1 purchase left'], [2, '2 purchases left']])(
        'counts %i purchases',
        async (stock, words) => {
            await openHeader(
                detail({ give_escrow: '2', state: { status: 'open', give_remaining: String(stock) } }),
                [row({ escrow_remaining: String(stock) })],
            );
            expect(screen.getByText(words)).toBeTruthy();
            expect(/leftChip/.test(screen.getByText(words).className)).toBe(stock > 0);
        },
    );

    it('stacks its two boxes on every phone', () => {
        const css = readFileSync('web/src/templates/details/dispenserHeader.module.css', 'utf8');
        const [wide, phone] = css.split('@media (max-width: 1023px) {');
        const rules = phone.split('@media')[0];
        expect(rules).toMatch(/\.ticket \{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
        expect(rules).toMatch(/\.purchase \{[^}]*border-top: 2px dashed[^}]*border-left: 0;/);
        expect(wide).toMatch(/\.ticket \{[^}]*grid-template-columns: minmax\(0, 3fr\)/);
    });

    it.each([[0, 'no open dispensers.'], [1, '1 open dispenser.'], [2, '2 open dispensers. One payment can buy']])(
        'counts %i dispensers at the address',
        async (count, words) => {
            const rows = Array.from({ length: count }, (_, index) => row({ action_index: String(200000 + index) }));
            const { container } = await openHeader(detail(), rows);
            expect(container.textContent).toContain(`This address has ${words}`);
        },
    );

    it('uses none of the old words on any page', async () => {
        const pages = [
            () => openHeader(detail(), [row(), row({ action_index: '2' })]),
            () => openHeader(detail({ state: { status: 'expired', give_remaining: '0' } }), []),
            () => openShop([row(), row({ action_index: '2' })], PAY),
            () => openShop([row()], OWNER),
            () => openShop([row(), row({ action_index: '2', address: OWNER })], OWNER),
            () => openShop([], PAY),
        ];
        for (const open of pages) {
            const { container } = await open();
            expect(spoken(container)).not.toMatch(OLD_WORDS);
            expect(spoken(container)).toMatch(/dispenser/i);
            cleanup();
        }
    });
});

describe('requests', () => {
    it.each([1, 200])('stay fixed with %i dispensers', async (count) => {
        const rows = Array.from({ length: count }, (_, index) => row({ action_index: String(index) }));
        const shop = await openShop(rows, PAY);
        // Beyond a full answer one more read names the lowest price of all.
        expect(shop.client.read).toHaveBeenCalledTimes(count > 100 ? 5 : 4);
        cleanup();
        const owner = await openShop(rows, OWNER);
        expect(owner.client.read).toHaveBeenCalledTimes(3);
        cleanup();
        const header = await openHeader(detail(), rows);
        expect(header.client.read).toHaveBeenCalledTimes(2);
    });
});
