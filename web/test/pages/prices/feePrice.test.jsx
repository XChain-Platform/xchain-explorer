// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import marketFixture from '../../fixtures/testnet/TDOGE_api_markets_VELVETDUCK-996efe6262f3.json';
import networkFixture from '../../fixtures/testnet/TDOGE_api_network-7c19858413bf.json';
import tokenFixture from '../../fixtures/testnet/TDOGE_api_token_VELVETDUCK-65cf8737504e.json';
import { HomePage } from '../../../src/pages/home/HomePage.jsx';
import { statCards } from '../../../src/pages/home/statCards.js';
import { PriceAgreement } from '../../../src/pages/prices/FeePrice.jsx';
import { readRound } from '../../../src/pages/prices/priceLanding.js';
import { arrivedRound } from '../../../src/pages/prices/priceRound.js';
import { TokenPage } from '../../../src/pages/token/TokenPage.jsx';
import { TokenDataTabs } from '../../../src/pages/token/tokenTabs.js';
import { setPreference } from '../../../src/shell/preferences.js';

const NOW = 1798480500;
const never = new Promise(() => {});

// A euro is worth 1.25 dollars on every market
const EUR_RATES = {
    'BTC/EUR': '38813.36800000',
    'DOGE/USD': '0.10000000', 'DOGE/EUR': '0.08000000',
    'LTC/USD': '50.00000000', 'LTC/EUR': '40.00000000',
};

// The rows the live explorer answered for one round, with the fields the page reads
function roundBody({ time = '1798480200', validators = 4, price = '0.44595610', rates = {} } = {}) {
    const row = {
        block_timestamp: time, round_number: '29189', status: 'finalized', validator_count: validators,
    };
    return { data: [
        ...(price === null ? [] : [{ ...row, coin_pair: 'XCHAIN/USD', price }]),
        { ...row, coin_pair: 'BTC/USD', price: '48516.71000000' },
        ...Object.entries(rates).map(([pair, value]) => ({ ...row, coin_pair: pair, price: value })),
    ] };
}

function tokenBody(tick = 'XCHAIN', price = '0.00000000', coin = 'BTC') {
    return {
        ...tokenFixture.body,
        info: { ...tokenFixture.body.info, coin, tick },
        market: { price, floor: price },
        supply: { ...tokenFixture.body.supply, current: '1000' },
    };
}

function tokenClient({ tick, price, coin, prices = Promise.resolve(roundBody()) } = {}) {
    return {
        read: vi.fn((name) => {
            if (name === 'token') return Promise.resolve(tokenBody(tick, price, coin));
            if (name === 'tokenMarkets') return Promise.resolve({ data: [], total: 0 });
            if (name === 'priceSnapshots') return prices;
            return Promise.resolve({ data: [], total: 0 });
        }),
        readNetwork: () => Promise.resolve(networkFixture.body),
        url: () => '/icon.png',
    };
}

function homeClient(prices) {
    return {
        read: vi.fn((name) => {
            if (name === 'priceSnapshots') return prices;
            if (name === 'token') return Promise.resolve(tokenBody());
            return Promise.resolve({
                network: networkFixture.body,
                blocks: { total: 0, data: [] },
                history: { total: 0, data: [] },
                actionsTotal: 10,
            });
        }),
    };
}

function openToken(options = {}) {
    const client = tokenClient(options);
    const { tick = 'XCHAIN', id = tick, coin = 'BTC' } = options;
    return { client, view: render(<TokenPage coin={coin} id={id} client={client} tis={null} />) };
}

function openHome(prices, network = 'mainnet') {
    const client = homeClient(prices);
    return { client, view: render(<HomePage network={network} client={client} />) };
}

async function row(view, label) {
    const term = await view.findByText(label, { selector: 'dt' });
    return term.parentElement.querySelector('dd');
}

async function priceCard() {
    const stats = await screen.findByRole('region', { name: 'Network statistics' });
    return stats.children[0];
}

beforeEach(() => { vi.spyOn(Date, 'now').mockReturnValue(NOW * 1000); });
afterEach(() => {
    cleanup();
    setPreference('fiat', 'USD');
    window.history.replaceState(null, '', '/');
    vi.restoreAllMocks();
});

describe('who agreed on the price and when', () => {
    it.each([
        ['several validators', { validators: 4 }, 'Agreed by 4 validators, 5 min ago'],
        ['one validator', { validators: 1 }, 'Agreed by 1 validator, 5 min ago'],
        ['a thousand validators', { validators: 1000 }, 'Agreed by 1,000 validators, 5 min ago'],
        ['no validator count', { validators: null }, 'Agreed 5 min ago'],
        ['no time', { time: null }, 'Agreed by 4 validators'],
        ['neither', { validators: null, time: null }, 'Price rounds'],
    ])('reads %s from the round', (_case, fields, text) => {
        render(<PriceAgreement coin="BTC" round={readRound(roundBody(fields))} />);
        const link = screen.getByRole('link');
        expect(link.textContent).toBe(text);
        expect(link.getAttribute('href')).toBe('/BTC/price_snapshots');
    });

    it('gives the exact time as list times do', () => {
        render(<PriceAgreement coin="BTC" round={readRound(roundBody())} />);
        expect(screen.getByText('5 min ago').title).toBe('2026-12-28 17:50 UTC');
    });
});

describe('waiting for the price', () => {
    const after = (ms) => new Promise((resolve) => { setTimeout(resolve, ms, 'round'); });

    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });

    it('takes a price a moment behind the page, so nothing flashes', async () => {
        const result = arrivedRound(after(100));
        await vi.advanceTimersByTimeAsync(100);
        expect(await result).toEqual({ priceRound: 'round' });
    });

    it('lets the page go after a quarter second', async () => {
        const result = arrivedRound(never);
        await vi.advanceTimersByTimeAsync(250);
        expect(await result).toEqual({ priceRound: null, pricePending: never });
    });
});

describe('home fee price card', () => {
    it('names the price, keeps the floor and links to the price rounds', async () => {
        const { client } = openHome(Promise.resolve(roundBody()));
        const card = await priceCard();

        expect(card.textContent).toBe('XCHAIN fee price$0.45Floor $0.00Agreed by 4 validators, 5 min ago');
        expect(within(card).getByRole('link').getAttribute('href')).toBe('/BTC/price_snapshots');
        expect(client.read.mock.calls.map(([name]) => name))
            .toEqual(['home', 'home', 'home', 'token', 'priceSnapshots', 'pending', 'pending', 'pending']);
    });

    it('keeps the fee price apart from a market price', () => {
        const chain = { ok: true, network: { coin: { price: { usd: '50000' } } } };
        const xchain = { ok: true, body: { market: { price: '0.00004', floor: '0.00003' } } };
        const input = { chains: [chain, chain, chain], xchain };
        const [withRound] = statCards({ ...input, priceRound: readRound(roundBody()) });
        const [withoutRound] = statCards(input);

        expect([withRound.label, withRound.value]).toEqual(['XCHAIN fee price', '$0.45']);
        expect([withoutRound.label, withoutRound.value]).toEqual(['XCHAIN price', '$2.00']);
    });

    it.each([
        ['failed', () => Promise.reject(new Error('down'))],
        ['empty', () => Promise.resolve({ data: [] })],
        ['without an XCHAIN price', () => Promise.resolve(roundBody({ price: null }))],
    ])('claims no fee price when the round is %s', async (_case, prices) => {
        openHome(prices());
        expect((await priceCard()).textContent).toBe('XCHAIN priceNo trades yet');
    });

    it('opens before a slow price and fills it in', async () => {
        let answer;
        openHome(new Promise((resolve) => { answer = resolve; }));
        expect((await priceCard()).textContent).toBe('XCHAIN price–');

        answer(roundBody());
        expect(await screen.findByText('XCHAIN fee price')).toBeTruthy();
        expect((await priceCard()).textContent).toContain('$0.45');
    });
});

describe('token page fee price row', () => {
    it('shows the price, who agreed and when, with the reads the page already made', async () => {
        const { client, view } = openToken();
        const value = await row(view, 'Fee price');

        expect(value.textContent).toBe('$0.45Agreed by 4 validators, 5 min ago');
        expect(within(value).getByRole('link').getAttribute('href')).toBe('/BTC/price_snapshots');
        expect((await row(view, 'Price')).textContent).toBe('No trades yet');
        expect(client.read.mock.calls.filter(([name]) => name === 'priceSnapshots')).toHaveLength(1);
        expect([...view.container.querySelectorAll('dt')].at(-1).textContent).toBe('Fee price');
    });

    it('converts a trade price by its own coin, not by the fee price', async () => {
        const { view } = openToken({ price: '0.0001' });

        expect((await row(view, 'Price')).textContent).toBe('0.0001 BTC$4.85');
        expect((await row(view, 'Market cap')).textContent).toBe('0.1 BTC$4,851.67');
        expect((await row(view, 'Fee price')).textContent).toContain('$0.45');
    });

    it.each(['VELVETDUCK', 'XCHAIN.CARD', 'XCHAINS'])('leaves %s without a fee price', async (tick) => {
        const { view } = openToken({ tick });
        await row(view, 'Price');
        expect([...view.container.querySelectorAll('dt')].map((label) => label.textContent)).toEqual([
            'Blockchain', 'Current supply', 'Max supply', 'Owner',
            'Market cap', 'Price', 'Floor', '24h volume',
        ]);
    });

    it.each([
        ['failed', () => Promise.reject(new Error('down')), 'Unavailable right now'],
        ['without an XCHAIN price', () => Promise.resolve(roundBody({ price: null })), 'Unavailable right now'],
    ])('shows no figure when the round is %s', async (_case, prices, text) => {
        const { view } = openToken({ prices: prices() });
        expect((await row(view, 'Fee price')).textContent).toBe(text);
    });

    it('opens before a slow price and fills it in', async () => {
        let answer;
        const { view } = openToken({ prices: new Promise((resolve) => { answer = resolve; }) });
        expect((await row(view, 'Fee price')).textContent).toBe('Loading');
        expect(view.getByRole('tab', { name: 'Overview' })).toBeTruthy();

        answer(roundBody());
        expect(await view.findByText('$0.45')).toBeTruthy();
    });

    it('stays open when the price never answers', async () => {
        const { view } = openToken({ prices: never });
        expect((await row(view, 'Current supply')).textContent).toBe('1,000');
    });
});

describe('the same price on both pages', () => {
    const open = async (body, network = 'mainnet') => {
        openHome(Promise.resolve(body), network);
        const card = await priceCard();
        const coin = network === 'testnet' ? 'TBTC' : 'BTC';
        const { view } = openToken({ coin, prices: Promise.resolve(body) });
        return { card, value: await row(view, 'Fee price') };
    };

    it.each([
        ['25 hours', 90000, '25 h ago'],
        ['3 days', 259200, '3 days ago'],
        ['400 days', 34560000, '400 days ago'],
    ])('keeps a price that is %s old, with its age', async (_case, age, text) => {
        const { card, value } = await open(roundBody({ time: String(NOW - age) }));
        expect(card.textContent).toBe(`XCHAIN fee price$0.45Floor $0.00Agreed by 4 validators, ${text}`);
        expect(value.textContent).toBe(`$0.45Agreed by 4 validators, ${text}`);
    });

    it('gives no odd age when the clock is behind the round', async () => {
        const { card, value } = await open(roundBody({ time: String(NOW + 7200) }));
        expect(card.textContent).toContain('$0.45Floor $0.00Agreed by 4 validators, just now');
        expect(value.textContent).toBe('$0.45Agreed by 4 validators, just now');
    });

    it('links to the price rounds of its own network', async () => {
        const { card, value } = await open(roundBody(), 'testnet');
        expect(within(card).getByRole('link').getAttribute('href')).toBe('/TBTC/price_snapshots');
        expect(within(value).getByRole('link').getAttribute('href')).toBe('/TBTC/price_snapshots');
    });

    it('takes a zero price as no price', async () => {
        const { card, value } = await open(roundBody({ price: '0.00000000' }));
        expect(card.textContent).toBe('XCHAIN priceNo trades yet');
        expect(value.textContent).toBe('Unavailable right now');
    });

    it('follows the chosen currency', async () => {
        setPreference('fiat', 'EUR');
        const { card, value } = await open(roundBody({ rates: EUR_RATES }));
        expect(card.textContent).toBe('XCHAIN fee price€0.36Floor €0.00Agreed by 4 validators, 5 min ago');
        expect(value.textContent).toBe('€0.36Agreed by 4 validators, 5 min ago');
    });
});

describe('empty Prices tab', () => {
    it('uses the token name the explorer answered, not the address typed', async () => {
        window.history.replaceState(null, '', '/BTC/token/xchain?tab=prices');
        const { view } = openToken({ id: 'xchain' });
        expect(await view.findByText('This tab lists prices a token oracle publishes for XCHAIN, not sales.'))
            .toBeTruthy();
    });

    async function openPrices(tick, body) {
        window.history.replaceState(null, '', '/');
        const client = {
            readCount: () => Promise.resolve({ total: body.data.length, data: [] }),
            read: () => Promise.resolve(body),
        };
        const view = render(
            <TokenDataTabs coin="TDOGE" tick={tick} client={client} markets={marketFixture.body} />,
        );
        view.getByRole('tab', { name: 'Prices' }).click();
        return view;
    }

    it.each(['XCHAIN', 'VELVETDUCK', 'A'.repeat(250)])('says what it lists for %s', async (tick) => {
        const view = await openPrices(tick, { data: [], total: 0 });
        expect(await view.findByRole('heading', { name: 'No oracle prices' })).toBeTruthy();
        const text = view.getByText(`This tab lists prices a token oracle publishes for ${tick}, not sales.`);
        expect(text.className).toMatch(/anyBreak/);
    });

    it('lists the prices of a token that has them, without the empty text', async () => {
        const view = await openPrices('MGRTEST', { total: 1, data: [{
            action: 'PRICE', action_format: 1, action_index: '6721', block_index: '68108455', coin: 'DOGE',
            fiat: 'USD', source: 'ndDEAAyn7DcGeaQ6chBWH2vaSdYAXVGNhc', status: 'valid', tick: 'MGRTEST',
            timestamp: '1795636103', value: '0.1', version: 1,
        }] });
        expect(await view.findByRole('table')).toBeTruthy();
        expect(view.queryByText('No oracle prices')).toBeNull();
    });

    it('leaves the empty text of other tabs alone', async () => {
        const view = await openPrices('XCHAIN', { data: [], total: 0 });
        view.getByRole('tab', { name: 'Sends' }).click();
        expect(await view.findByRole('heading', { name: 'No sends' })).toBeTruthy();
        expect(view.getByText('There are no records in this list.')).toBeTruthy();
    });
});
