// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ShopPage } from '../../src/pages/shop/ShopPage.jsx';
import { DispenserHeader } from '../../src/templates/details/DispenserHeader.jsx';
import { withOffers } from './offerAnswers.js';

const PAY = Object.freeze({
    BTC: 'bc1q2ketcccek4x636xuq27ywexk4sy0e2mg0npv7t',
    LTC: 'ltc1q2ketcccek4x636xuq27ywexk4sy0e2mgxyz0pq',
    DOGE: 'DH5yaieqoZN36fDVciNyRueRGvGLR3mr7L',
});
const FREE = Object.freeze({ blocked_by: null, changing: false, buyers: [] });
const LATER = Math.floor(Date.now() / 1000) + 1e6;

function row(coin, limits = FREE) {
    return {
        action: 'DISPENSER', action_index: '100', block_index: '982564', status: 'valid', source: PAY[coin],
        address: PAY[coin], give_tick: 'XCHAIN', give_coin: coin, give_amount: '1', give_escrow: '10',
        give_ownership: 0, get_coin: coin, get_tick: null, get_amount: '0.001', fiat_amount: null,
        fiat_code: null, oracle_address: null, price_stale: false, current_status: 'open',
        escrow_remaining: '10', current_expiration: LATER, payment_limits: limits,
    };
}

function dispenserPage(coin, client, limits = FREE) {
    const data = {
        ...row(coin, limits), get_address: PAY[coin],
        state: { status: 'open', give_remaining: '10', expiration: LATER, payment_limits: limits },
    };
    return <DispenserHeader data={data} coin={coin} client={client} />;
}

function addressPage(coin, client) {
    return <ShopPage coin={coin} id={PAY[coin]} client={client} />;
}

const settle = () => act(async () => { await new Promise((resolve) => { setTimeout(resolve, 0); }); });

async function open(page, coin = 'BTC', limits = FREE) {
    const client = {
        read: vi.fn(withOffers((endpoint) => Promise.resolve(endpoint === 'addressDispensers'
            ? { data: [row(coin, limits)], total: 1 } : { data: [], total: 0 }))),
        readNetwork: vi.fn(() => Promise.resolve({ coin: {}, network: { time: Math.floor(Date.now() / 1000) } })),
    };
    const { container } = render(page(coin, client, limits));
    await settle();
    return container;
}

const button = () => screen.getByRole('button', { name: 'Copy address' });
const shownAddress = () => button().parentElement;
const word = () => shownAddress().querySelector('[role="status"]').textContent;
const press = async (node) => { fireEvent.click(node); await settle(); };

const PAGES = [['a dispenser', dispenserPage], ['an address', addressPage]];
const CHAINS = PAGES.flatMap(([name, page]) => Object.keys(PAY).map((coin) => [name, coin, page]));

let writeText;
beforeEach(() => {
    writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { clipboard: { writeText } });
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('the address to pay to', () => {
    it.each(CHAINS)('is copied whole by a click on it on the page of %s on %s', async (name, coin, page) => {
        await open(page, coin);
        expect(shownAddress().textContent).toBe(PAY[coin]);
        await press(shownAddress());
        expect(writeText.mock.calls).toEqual([[PAY[coin]]]);
        expect(word()).toBe('Copied');
    });

    it.each(PAGES)('is copied by the button beside it, for the keyboard, on the page of %s', async (name, page) => {
        await open(page);
        expect(button().tagName).toBe('BUTTON');
        expect(button().tabIndex).toBe(0);
        await press(button());
        expect(writeText.mock.calls).toEqual([[PAY.BTC]]);
        expect(word()).toBe('Copied');
    });

    it('is copied alone whatever the QR code holds', async () => {
        await open(dispenserPage);
        for (const choice of screen.getAllByRole('radio')) {
            fireEvent.click(choice);
            await press(shownAddress());
        }
        expect(writeText.mock.calls).toEqual([[PAY.BTC], [PAY.BTC]]);
    });

    it('is copied alone when the page of an address holds an amount', async () => {
        await open(addressPage);
        fireEvent.change(screen.getByRole('textbox'), { target: { value: '0.002' } });
        await press(shownAddress());
        expect(writeText.mock.calls).toEqual([[PAY.BTC]]);
    });

    it('can still be marked by hand without being copied', async () => {
        await open(dispenserPage);
        vi.spyOn(window, 'getSelection').mockReturnValue({ isCollapsed: false });
        fireEvent.mouseDown(shownAddress(), { clientX: 10, clientY: 10 });
        fireEvent.click(shownAddress(), { clientX: 90, clientY: 10 });
        await settle();
        expect(writeText).not.toHaveBeenCalled();
        expect(word()).toBe('');
        // A plain click copies although the marking is still there.
        fireEvent.mouseDown(shownAddress(), { clientX: 50, clientY: 10 });
        fireEvent.click(shownAddress(), { clientX: 51, clientY: 10 });
        await settle();
        expect(writeText.mock.calls).toEqual([[PAY.BTC]]);
    });

    it.each([
        ['refuses', { clipboard: { writeText: () => Promise.reject(new Error('denied')) } }],
        ['has no clipboard', {}],
    ])('is never called copied when the browser %s', async (name, browser) => {
        await open(dispenserPage);
        vi.stubGlobal('navigator', browser);
        await press(shownAddress());
        expect(word()).toBe('Not copied');
        expect(shownAddress().querySelector('.lucide-check')).toBeNull();
    });

    it('is called copied only once the browser has answered, and only for a moment', async () => {
        await open(dispenserPage);
        vi.useFakeTimers();
        let answer;
        writeText.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
        fireEvent.click(shownAddress());
        await act(async () => {});
        expect(word()).toBe('');
        await act(async () => answer());
        expect(word()).toBe('Copied');
        expect(shownAddress().querySelector('.lucide-check')).not.toBeNull();
        act(() => vi.advanceTimersByTime(2000));
        expect(word()).toBe('');
        expect(shownAddress().querySelector('.lucide-copy')).not.toBeNull();
    });

    it.each(PAGES)('is absent with its button where buying would not work on the page of %s', async (name, page) => {
        const container = await open(page, 'BTC', { ...FREE, changing: true });
        expect(container.querySelector('svg[role="img"]')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Copy address' })).toBeNull();
        expect(container.querySelector('[title="Copy address"]')).toBeNull();
    });

    it('gives no room to the icon and to the word after copying', () => {
        const css = readFileSync('web/src/dispenser/paymentAddress.module.css', 'utf8');
        expect(css).toMatch(/\.button \{\s*position: absolute;/);
        expect(css).toMatch(/\.result \{\s*position: absolute;/);
    });
});
