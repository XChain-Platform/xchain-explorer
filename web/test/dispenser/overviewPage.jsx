// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';

import { PAGE_ROWS } from '../../src/dispenser/offerReads.js';
import { ShopPage } from '../../src/pages/shop/ShopPage.jsx';
import { offerAnswer } from './offerAnswers.js';

export const COIN = 'BTC';
export const PAY = 'bc1q2ketcccek4x636xuq27ywexk4sy0e2mg0npv7t';
export const FREE = Object.freeze({ blocked_by: null, changing: false, buyers: [] });
export const HELD = Object.freeze({ payment_limits: { ...FREE, changing: true } });
export const MINUTE = 60000;
export const now = () => Math.floor(Date.now() / 1000);

/** Writes one open dispenser paid at `PAY` as the list answers it. */
export function row(index, overrides = {}) {
    return {
        action: 'DISPENSER', action_index: String(index), address: PAY, source: 'owner', status: 'valid',
        current_status: 'open', current_expiration: now() + 1e6, block_index: '982564',
        give_tick: 'XCHAIN', give_coin: COIN, give_amount: '1', give_escrow: '10', give_ownership: 0,
        escrow_remaining: '10', get_coin: COIN, get_tick: null, get_amount: '0.001', fiat_amount: null,
        fiat_code: null, oracle_address: null, price_stale: false, payment_limits: FREE, ...overrides,
    };
}

/** Writes `count` dispensers, `make` says what is special about each. */
export function rowsOf(count, make = () => ({})) {
    return Array.from({ length: count }, (_, index) => row(100 + index, make(index)));
}

function nameOf(endpoint, query) {
    if (endpoint === 'dispensersAccepted') return 'accepted';
    if (endpoint !== 'dispensers') return endpoint;
    if (query.limit === PAGE_ROWS) return 'list';
    return query.page === undefined ? 'serving' : 'search';
}

/**
 * Answers every read of the page out of `state.rows`, which a test may change.
 *
 * A name in `state.fails` fails. One in `state.waits` hangs until the test calls `answer` of its
 * entry in `state.calls`. `most` counts the reads that were under way together.
 */
export function serve(rows, { token = { info: { decimals: 8 } }, fails = [], waits = [] } = {}) {
    const state = { rows, calls: [], fails: new Set(fails), waits: new Set(waits), under: 0, most: 0 };
    function start(name, query, signal, body) {
        return new Promise((resolve, reject) => {
            let over = false;
            const end = (finish, value) => {
                if (!over) state.under -= 1;
                over = true;
                finish(value);
            };
            const call = { name, query, signal, answer: (other = body()) => end(resolve, other) };
            state.calls.push(call);
            state.under += 1;
            state.most = Math.max(state.most, state.under);
            signal?.addEventListener('abort', () => { if (!over) { over = true; state.under -= 1; } }, { once: true });
            if (state.fails.has(name)) end(reject, new Error('offline'));
            else if (!state.waits.has(name)) Promise.resolve().then(() => call.answer());
        });
    }
    const all = () => ({ data: state.rows, total: state.rows.length });
    state.client = {
        read: vi.fn((endpoint, params, { query, signal } = {}) => {
            const name = nameOf(endpoint, query);
            return start(name, query, signal, () => {
                if (name === 'token') return token;
                if (name === 'addressDispensers') return { data: state.rows.slice(0, 100), total: state.rows.length };
                return query ? offerAnswer(endpoint, query, all()) : { data: [], total: 0 };
            });
        }),
        readNetwork: vi.fn((coin, { signal } = {}) => start('network', undefined, signal, () => (
            { coin: { price: { usd: '50000' } }, network: { time: now() } }
        ))),
    };
    state.of = (name) => state.calls.filter((call) => call.name === name);
    state.count = () => state.calls.length;
    return state;
}

export const settle = () => act(async () => { for (let turn = 0; turn < 60; turn += 1) await Promise.resolve(); });

/** Lets time go by in steps, so that every read that is due starts and ends. */
export async function pass(milliseconds) {
    for (let left = milliseconds; left > 0; left -= 5000) {
        act(() => { vi.advanceTimersByTime(Math.min(left, 5000)); });
        await settle();
    }
}

export async function openPage(rows, options) {
    const state = serve(rows, options);
    state.view = render(<ShopPage coin={COIN} id={PAY} client={state.client} />);
    await settle();
    return state;
}

export const text = () => document.body.textContent;
export const field = () => screen.getByRole('textbox', { name: 'Amount to send' });
export const send = (value) => fireEvent.change(field(), { target: { value } });
export const payment = () => screen.getByRole('region', { name: 'Payment' });
export const receipt = () => screen.getByRole('region', { name: 'What the payment buys' });
export const cards = () => screen.queryAllByRole('article').map((card) => Number(card.getAttribute('aria-label').split(' ')[1]));
export const choose = (index) => fireEvent.click(screen.getByRole('button', { name: `Choose dispenser ${index}` }));
export const searchFor = (value) => (
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search a token for sale' }), { target: { value } })
);
/** Opens the order of the list and names what it offers. */
export function openOrders() {
    fireEvent.click(screen.getByRole('combobox', { name: 'Sort the dispensers' }));
    return screen.getAllByRole('option');
}

export const sortBy = (label) => fireEvent.click(openOrders().find((option) => option.textContent.includes(label)));

/** Hides or shows the whole page the way another tab in front of it does. */
export function hidePage(hidden) {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
}
