// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TYPING_MS } from '../../src/dispenser/useAddressOffers.js';
import { ShopPage } from '../../src/pages/shop/ShopPage.jsx';
import { Router } from '../../src/shell/Router.jsx';
import { codeOf, drawnCode } from './drawnCode.js';
import { openMenu, pickCurrency, sendMenu } from './currencyPick.js';
import {
    cards, field, HELD, hidePage, MINUTE, openOrders, openPage, pass, PAY, payment, receipt, row, rowsOf, searchFor, send, serve, settle, sortBy, text,
} from './overviewPage.jsx';

const code = () => document.querySelector('svg[role="img"]');
const names = (calls) => calls.map(({ name }) => name);
const tokens = (count, over) => rowsOf(count, (index) => ({ get_tick: `T${index}`, get_amount: '5', ...over }));
const wait = async (milliseconds) => {
    act(() => { vi.advanceTimersByTime(milliseconds); });
    await settle();
};

beforeEach(() => { vi.useFakeTimers(); });

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe('the reads of the overview', () => {
    it.each([1, 9, 100])('are the same five, never more than three together, with %i dispensers', async (count) => {
        const state = await openPage(rowsOf(count));
        expect(names(state.calls)).toEqual(['accepted', 'serving', 'addressMempool', 'network', 'list']);
        expect(state.most).toBe(3);
    });

    it.each([300, 2000])('add one for the lowest price when the page opens with %i dispensers, and none later', async (count) => {
        const state = await openPage(rowsOf(count));
        expect(names(state.calls).sort()).toEqual(['accepted', 'addressMempool', 'list', 'network', 'search', 'serving']);
        expect(state.most).toBe(3);
        await pass(MINUTE);
        expect(state.of('search')).toHaveLength(1);
    });

    it.each(['accepted', 'serving', 'addressMempool', 'network'])('wait for %s before the next round when the page opens', async (name) => {
        const state = await openPage(rowsOf(30), { waits: [name] });
        const before = names(state.calls);
        expect(before).toEqual(name === 'accepted' ? ['accepted'] : ['accepted', 'serving', 'addressMempool', 'network']);
        state.waits.clear();
        act(() => { state.of(name)[0].answer(); });
        await settle();
        expect(state.of('list')).toHaveLength(1);
        expect(state.most).toBe(3);
    });

    it('wait for the whole round when it says early that the last dispenser is gone', async () => {
        const state = await openPage([row(1), row(2, { get_tick: 'PEPE', get_amount: '5' })]);
        state.rows = [row(2, { get_tick: 'PEPE', get_amount: '5' })];
        state.most = 0;
        state.calls.length = 0;
        state.waits.add('network').add('addressMempool').add('accepted').add('list');
        await pass(MINUTE);
        expect(names(state.calls)).toEqual(['serving', 'addressMempool', 'network']);
        expect(state.most).toBe(3);
    });

    it('run as one round after the other every minute', async () => {
        const state = await openPage(rowsOf(30));
        state.calls.length = 0;
        state.most = 0;
        await pass(MINUTE);
        expect(names(state.calls)).toEqual(['serving', 'addressMempool', 'network', 'accepted', 'list']);
        await pass(9 * MINUTE);
        expect(state.count()).toBe(50);
        expect(state.most).toBe(3);
    });

    it('never overlap while one of them hangs', async () => {
        const state = await openPage(rowsOf(30));
        state.most = 0;
        state.waits.add('network');
        await pass(5 * MINUTE);
        state.waits.clear();
        state.waits.add('list');
        await pass(5 * MINUTE);
        expect(state.most).toBeLessThanOrEqual(3);
    });

    it('stay three with a token whose decimals nobody names', async () => {
        const state = await openPage(tokens(3), { token: {} });
        await pass(3 * MINUTE);
        expect(state.of('token').length).toBeGreaterThan(2);
        expect(state.most).toBe(3);
    });

    it('rest while the page is hidden, and run when it is seen again', async () => {
        const state = await openPage(rowsOf(30));
        hidePage(true);
        state.calls.length = 0;
        await pass(10 * MINUTE);
        expect(state.count()).toBe(0);
        hidePage(false);
        await settle();
        expect(names(state.calls)).toEqual(['serving', 'addressMempool', 'network', 'accepted', 'list']);
    });

    it.each([
        ['the list', () => rowsOf(30), undefined], ['the decimals of a token', () => tokens(3), { token: {} }],
    ])('do not go on with %s when the page is hidden during a round', async (what, rows, options) => {
        const state = await openPage(rows(), options);
        state.waits.add('network');
        await pass(MINUTE);
        hidePage(true);
        state.calls.length = 0;
        state.waits.clear();
        await pass(MINUTE);
        expect(state.count()).toBe(0);
    });

    it('end with the page', async () => {
        const state = await openPage(rowsOf(30));
        state.waits.add('list').add('accepted').add('serving');
        await pass(MINUTE);
        state.view.unmount();
        expect(state.under).toBe(0);
        const count = state.count();
        await pass(5 * MINUTE);
        expect(state.count()).toBe(count);
    });
});

describe('the search of the list', () => {
    const ROWS = () => rowsOf(30, (index) => ({ give_tick: index % 2 ? 'RAREFROG' : 'MOONCAT' }));

    it('waits until the visitor pauses, then asks once for the whole word', async () => {
        const state = await openPage(ROWS());
        state.calls.length = 0;
        for (const word of ['r', 'ra', 'rar', 'rare']) {
            searchFor(word);
            await wait(TYPING_MS - 50);
        }
        expect(state.count()).toBe(0);
        expect(screen.getByRole('searchbox').value).toBe('rare');
        await wait(50);
        expect(state.calls.map(({ name, query }) => [name, query.sells, query.page])).toEqual([['list', 'rare', 1]]);
        expect(cards()).toEqual(Array.from({ length: 12 }, (_, index) => 101 + index * 2));
    });

    it('ends the older read, whose late answer changes nothing', async () => {
        const state = await openPage(ROWS());
        state.waits.add('list');
        searchFor('rare');
        await wait(TYPING_MS);
        const [, older] = state.of('list');
        searchFor('moon');
        expect(older.signal.aborted).toBe(true);
        await wait(TYPING_MS);
        const newer = state.of('list').at(-1);
        newer.answer();
        await settle();
        const shown = cards();
        older.answer();
        await settle();
        expect(cards()).toEqual(shown);
        expect(shown[0]).toBe(100);
    });

    it('does not ask for the same words in another spelling or with spaces', async () => {
        const state = await openPage(ROWS());
        searchFor('rare');
        await wait(TYPING_MS);
        state.calls.length = 0;
        searchFor('RARE ');
        await wait(TYPING_MS);
        expect(state.count()).toBe(0);
    });

    it('says when nothing matches and brings all back', async () => {
        await openPage(ROWS());
        searchFor('nothing');
        await wait(TYPING_MS);
        expect(cards()).toEqual([]);
        expect(text()).toContain('No dispenser here matches your search.');
        fireEvent.click(screen.getByRole('button', { name: 'Show all dispensers' }));
        await wait(TYPING_MS);
        expect(cards()).toHaveLength(12);
        expect(screen.getByRole('searchbox').value).toBe('');
    });

    it('leaves the payment alone', async () => {
        await openPage(ROWS());
        const before = [payment().innerHTML, receipt().innerHTML];
        searchFor('nothing');
        await wait(TYPING_MS);
        expect([payment().innerHTML, receipt().innerHTML]).toEqual(before);
    });
});

describe('the order, the filter and the pages of the list', () => {
    const MIXED = () => rowsOf(30, (index) => (index % 3 === 0
        ? { get_tick: 'PEPE', get_amount: String(40 - index) } : { escrow_remaining: String(index + 1), give_escrow: '50' }));
    const filterBy = (title) => {
        fireEvent.click(screen.getByRole('button', { name: /^Paid with: / }));
        fireEvent.click(screen.getAllByRole('option').find((option) => (
            title ? option.title === title : option.textContent === 'Paid with: all'
        )));
    };
    const order = () => screen.getByRole('combobox', { name: 'Sort the dispensers' });
    const offered = () => {
        const found = openOrders().map((option) => option.textContent);
        fireEvent.click(order());
        return found;
    };

    it('sort at once', async () => {
        const state = await openPage(MIXED());
        sortBy('Newest');
        await wait(0);
        expect(cards()[0]).toBe(129);
        sortBy('Most left');
        await wait(0);
        expect(cards()[0]).toBe(129);
        expect(state.of('list').map(({ query }) => query.order)).toEqual(['oldest', 'newest', 'left']);
    });

    it('offer the lowest price only within one coin or token', async () => {
        const state = await openPage(MIXED());
        expect(offered()).toEqual(['Oldest first', 'Newest first', 'Most left first']);
        filterBy('PEPE');
        await wait(0);
        expect(offered()).toEqual(['Oldest first', 'Newest first', 'Most left first', 'Lowest price first']);
        sortBy('Lowest price');
        await wait(0);
        expect(cards().slice(0, 2)).toEqual([127, 124]);
        filterBy(null);
        await wait(0);
        expect(order().value).toBe('oldest');
        expect(state.of('list').at(-1).query).toEqual({ address: PAY, open: 1, order: 'oldest', page: 1, limit: 12 });
        expect(sendMenu().textContent).toBe('BTC');
    });

    it('turn, and start at the first one again with another search', async () => {
        await openPage(MIXED());
        fireEvent.click(screen.getByRole('button', { name: /next/i }));
        await wait(0);
        expect(cards()).toEqual(Array.from({ length: 12 }, (_, index) => 112 + index));
        sortBy('Newest');
        await wait(0);
        expect(cards()[0]).toBe(129);
    });

    it('go back to the last page that is there when the list got shorter', async () => {
        const state = await openPage(rowsOf(30));
        fireEvent.click(screen.getByRole('button', { name: /next/i }));
        await wait(0);
        fireEvent.click(screen.getByRole('button', { name: /next/i }));
        await wait(0);
        expect(cards()).toHaveLength(6);
        state.rows = rowsOf(14);
        await pass(MINUTE);
        await wait(0);
        expect(cards()).toEqual([112, 113]);
    });

    it('are absent with one dispenser, which has nothing to choose', async () => {
        await openPage(rowsOf(1));
        expect(screen.getByRole('heading', { name: 'Dispenser at this address' })).toBeTruthy();
        expect(screen.queryByRole('searchbox')).toBeNull();
        expect(screen.queryByRole('combobox')).toBeNull();
        expect(screen.queryByRole('button', { name: /Choose dispenser/ })).toBeNull();
    });
});

describe('a step back in the history of the browser', () => {
    it('leaves the page, what was typed and the order as they are', async () => {
        window.history.replaceState(null, '', `/BTC/shop/${PAY}`);
        const state = serve(rowsOf(30));
        render(
            <Router
                client={state.client}
                config={{ defaultNetwork: 'mainnet', legacyBase: 'https://legacy.example' }}
                routes={{ shop: ShopPage }}
            />,
        );
        await settle();
        send('0.02');
        sortBy('Newest');
        await wait(0);
        const count = state.count();
        act(() => { window.dispatchEvent(new PopStateEvent('popstate')); });
        await wait(0);
        expect(field().value).toBe('0.02');
        expect(cards()[0]).toBe(129);
        expect(state.count()).toBe(count);
    });
});

describe('a list that does not come', () => {
    it('leaves the payment as it is and says so when it fails, until the next try', async () => {
        const state = await openPage(rowsOf(30));
        state.fails.add('list');
        sortBy('Newest');
        await wait(0);
        expect(cards()).toEqual([]);
        expect(text()).toContain('Could not load these dispensers.');
        expect(drawnCode(code())).toEqual(codeOf(`bitcoin:${PAY}?amount=0.001`));
        state.fails.clear();
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        await settle();
        expect(cards()[0]).toBe(129);
    });

    it('does not hold back the payment while it hangs', async () => {
        const state = await openPage([row(1), row(2)]);
        state.waits.add('list');
        sortBy('Newest');
        await wait(0);
        expect(screen.getByRole('article', { name: 'Dispenser 1' }).parentElement.getAttribute('aria-busy')).toBe('true');
        expect(code()).toBeTruthy();
        expect(state.of('list')).toHaveLength(2);
    });

    it('takes old prices away after three minutes', async () => {
        const state = await openPage(rowsOf(30));
        state.fails.add('list');
        await pass(2.5 * MINUTE);
        expect(cards()).toHaveLength(12);
        await pass(MINUTE);
        expect(cards()).toEqual([]);
        expect(code()).toBeTruthy();
    });
});

describe('what the address takes', () => {
    it('is asked again every minute when the first answer fails', async () => {
        const state = await openPage(rowsOf(2), { fails: ['accepted'] });
        expect(code()).toBeNull();
        expect(state.of('serving')).toHaveLength(0);
        state.fails.clear();
        await pass(MINUTE);
        expect(code()).toBeTruthy();
    });

    it('stays known when a later answer fails', async () => {
        const state = await openPage([...rowsOf(2), row(200, { get_tick: 'PEPE', get_amount: '5' })]);
        state.fails.add('accepted');
        await pass(5 * MINUTE);
        expect(openMenu().map(({ title }) => title)).toEqual(['BTC', 'PEPE']);
        expect(code()).toBeTruthy();
    });

    it('keeps a token named like the coin apart from it', async () => {
        const state = await openPage([row(1), row(2, { get_tick: 'coin', get_amount: '7' })]);
        pickCurrency('coin');
        await settle();
        expect(field().value).toBe('7');
        expect(state.of('serving').map(({ query }) => query.accepts)).toEqual(['coin', 'COIN']);
        expect(payment().textContent).toContain('Send the token coin, not BTC.');
    });

    it('starts with the first one that sells', async () => {
        const state = await openPage([row(1, HELD), row(2, { ...HELD, get_tick: 'A' }), row(3, { get_tick: 'B', get_amount: '5' })]);
        await settle();
        expect(sendMenu().textContent).toBe('B');
        expect(field().value).toBe('5');
        expect(state.of('serving').map(({ query }) => query.accepts)).toEqual(['coin', 'B']);
        expect(state.of('search')).toHaveLength(1);
    });

    it('says why nothing is for sale when none sells', async () => {
        const state = await openPage(tokens(3, HELD));
        await settle();
        expect(state.of('serving')).toHaveLength(1);
        expect(state.of('search')).toHaveLength(1);
        expect(text()).toContain('There is nothing to pay for with T0 right now.');
        expect(receipt().textContent).toContain('No dispenser that takes T0 sells now.');
        expect(code()).toBeNull();
    });

    it('stays with what the visitor picked, also when it does not sell', async () => {
        await openPage([row(1), row(2, { ...HELD, get_tick: 'A' }), row(3, { get_tick: 'B', get_amount: '5' })]);
        pickCurrency('A');
        await settle();
        await pass(2 * MINUTE);
        expect(sendMenu().textContent).toBe('A');
        expect(code()).toBeNull();
        expect(cards()).toEqual([1, 2, 3]);
    });
});
