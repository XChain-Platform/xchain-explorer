// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CurrencyMenu, searchCurrencies } from '../../src/pages/shop/CurrencyMenu.jsx';
import { SendChoice } from '../../src/pages/shop/SendChoice.jsx';

const drawn = vi.hoisted(() => ({ entries: 0 }));

vi.mock('../../src/pages/shop/TokenArt.jsx', () => ({
    Currency: ({ currency }) => {
        drawn.entries += 1;
        return <span>{currency.code}</span>;
    },
}));

const LONG = `LONG${'NAME'.repeat(60)}`;
const coin = { key: 'coin', code: 'BTC', token: false, decimals: 8, count: 40 };
const token = (code, count = 1) => ({ key: `token ${code}`, code, token: true, decimals: 8, count });
const some = (count) => [coin, ...Array.from({ length: count - 1 }, (_, index) => token(`TOKEN${index + 1}`))];

const button = () => screen.getByRole('button', { name: /^Pay with: / });
const options = () => screen.getAllByRole('option');
const list = () => screen.getByRole('listbox', { name: 'Pay with' });
const active = () => {
    const holder = screen.queryByRole('combobox') ?? list();
    return document.getElementById(holder.getAttribute('aria-activedescendant'));
};
const press = (key) => fireEvent.keyDown(document.activeElement, { key });
const type = (value) => fireEvent.change(screen.getByRole('combobox'), { target: { value } });

function open(entries, { start = 'coin', ...props } = {}) {
    const changed = vi.fn();
    function Host() {
        const [value, setValue] = useState(start);
        const onChange = (key) => { changed(key); setValue(key); };
        return <CurrencyMenu coin="BTC" label="Pay with" options={entries} value={value} onChange={onChange} {...props} />;
    }
    render(<Host />);
    button().focus();
    fireEvent.click(button());
    return changed;
}

afterEach(cleanup);

describe('the choice of what to send', () => {
    const choice = (entries) => render(
        <SendChoice coin="BTC" amount="1" currencies={entries} total={entries.length} payWith={entries[0]} />,
    );

    it('is plain words with one entry', () => {
        choice([coin]);
        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.getByRole('textbox', { name: 'Amount to send' }).getAttribute('aria-describedby')).toBe('shop-unit');
        expect(document.getElementById('shop-unit').textContent).toBe('BTC');
    });

    it('is a drop-down from two entries on', () => {
        choice(some(2));
        expect(screen.getByRole('button', { name: 'What to send: BTC' }).getAttribute('aria-expanded')).toBe('false');
    });
});

describe('a drop-down of coins and tokens', () => {
    it.each([2, 8])('has no search with %i entries and takes the focus into its list', (count) => {
        open(some(count));
        expect(screen.queryByRole('combobox')).toBeNull();
        expect(options()).toHaveLength(count);
        expect(document.activeElement).toBe(list());
        expect(active()).toBe(options()[0]);
    });

    it.each([9, 500])('has a search with %i entries that takes the focus', (count) => {
        open(some(count));
        expect(options()).toHaveLength(count);
        expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Search a coin or token' }));
        expect(screen.getByRole('status').textContent).toBe(`${count} to choose from`);
        expect(active()).toBe(options()[0]);
    });

    it('tells a screen reader what it is, what is chosen and where the keys are', () => {
        open([...some(12), token(LONG)], { start: 'token TOKEN3' });
        expect(button().getAttribute('aria-haspopup')).toBe('listbox');
        expect(button().getAttribute('aria-expanded')).toBe('true');
        expect(button().getAttribute('aria-controls')).toBe(list().id);
        expect(screen.getByRole('combobox').getAttribute('aria-controls')).toBe(list().id);
        expect(options().filter((option) => option.getAttribute('aria-selected') === 'true').map(({ title }) => title)).toEqual(['TOKEN3']);
        expect(active().title).toBe('TOKEN3');
        expect(new Set(options().map(({ id }) => id)).size).toBe(13);
        expect(options().every(({ id }) => !/\s/.test(id))).toBe(true);
        expect(options().at(-1).title).toBe(LONG);
    });

    it.each([8, 30])('walks with the keys and stops at both ends with %i entries', (count) => {
        open(some(count));
        const at = () => options().indexOf(active());
        press('ArrowDown'); press('ArrowDown');
        expect(at()).toBe(2);
        press('ArrowUp');
        expect(at()).toBe(1);
        press('End');
        expect(at()).toBe(count - 1);
        press('ArrowDown');
        expect(at()).toBe(count - 1);
        press('PageUp');
        expect(at()).toBe(count - 7);
        press('Home');
        expect(at()).toBe(0);
        press('ArrowUp');
        expect(at()).toBe(0);
    });

    it.each([3, 30])('chooses with Enter and gives the focus back with %i entries', (count) => {
        const changed = open(some(count));
        press('ArrowDown');
        press('Enter');
        expect(changed.mock.calls).toEqual([['token TOKEN1']]);
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(document.activeElement).toBe(button());
        expect(button().textContent).toBe('TOKEN1');
    });

    it.each(['Escape', 'Tab'])('closes with %s, changes nothing and gives the focus back', (key) => {
        const changed = open(some(30));
        press('ArrowDown');
        press(key);
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(changed).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(button());
    });

    it('opens with an arrow on the button', () => {
        open(some(3));
        press('Escape');
        press('ArrowDown');
        expect(options()).toHaveLength(3);
    });

    it('closes with a press anywhere else and leaves the focus there', () => {
        const changed = open(some(3));
        document.body.tabIndex = 0;
        document.body.focus();
        fireEvent.pointerDown(document.body);
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(document.activeElement).not.toBe(button());
        expect(changed).not.toHaveBeenCalled();
    });

    it('finds an entry by its first letters in a short list', () => {
        open([coin, token('MOON'), token('PEPE'), token('PEACE')]);
        press('p');
        expect(active().title).toBe('PEPE');
        press('e'); press('a');
        expect(active().title).toBe('PEACE');
        press(' ');
        expect(button().textContent).toBe('PEACE');
    });

    it('says nothing new when the chosen entry is chosen again', () => {
        const changed = open(some(3));
        press('Enter');
        expect(changed).not.toHaveBeenCalled();
    });

    it('searches in any spelling, those that begin with the words first', () => {
        const changed = open([...some(9), token('RAREPEPE'), token('PEPECASH')]);
        type('pepe');
        expect(options().map(({ title }) => title)).toEqual(['PEPECASH', 'RAREPEPE']);
        expect(active().title).toBe('PEPECASH');
        expect(screen.getByRole('status').textContent).toBe('2 of 11');
        press('Enter');
        expect(changed.mock.calls).toEqual([['token PEPECASH']]);
    });

    it('says when nothing is found, and Enter does nothing then', () => {
        const changed = open(some(9));
        type('nothing like it');
        expect(screen.queryAllByRole('option')).toHaveLength(0);
        expect(screen.getByRole('status').textContent).toBe('No dispenser here takes that.');
        expect(screen.getByRole('combobox').hasAttribute('aria-activedescendant')).toBe(false);
        press('ArrowDown');
        press('Enter');
        expect(changed).not.toHaveBeenCalled();
        type('');
        expect(options()).toHaveLength(9);
        expect(active()).toBe(options()[0]);
    });

    it('leaves Home and End to the words in the search', () => {
        open(some(30));
        type('token');
        press('ArrowDown');
        const before = active();
        press('End');
        expect(active()).toBe(before);
    });

    it('draws two entries for a step through 500 of them', () => {
        open(some(500));
        press('ArrowDown');
        drawn.entries = 0;
        for (let step = 0; step < 10; step += 1) press('ArrowDown');
        expect(drawn.entries).toBe(20);
        drawn.entries = 0;
        type('TOKEN49');
        expect(options()).toHaveLength(11);
        expect(drawn.entries).toBeLessThanOrEqual(12);
    });

    it('says when the list holds only the most used ones', () => {
        open(some(20), { total: 1200 });
        expect(screen.getByRole('status').textContent).toBe('The 20 most used of 1,200');
    });

    it('has a first entry for all of them as a filter', () => {
        const changed = open(some(12), { start: null, all: 'Paid with: all' });
        expect(button().textContent).toBe('Paid with: all');
        expect(options()).toHaveLength(13);
        expect(options()[0].getAttribute('aria-selected')).toBe('true');
        press('ArrowDown');
        press('Enter');
        fireEvent.click(button());
        fireEvent.click(within(list()).getByText('Paid with: all'));
        expect(changed.mock.calls).toEqual([['coin'], [null]]);
    });
});

describe('the search in a list of coins and tokens', () => {
    it('answers all of them for no words', () => {
        const entries = some(4);
        expect(searchCurrencies(entries, '  ')).toBe(entries);
    });

    it('never mixes up the coin and a token of its name', () => {
        const found = searchCurrencies([coin, token('BTC')], 'btc');
        expect(found.map(({ key }) => key)).toEqual(['coin', 'token BTC']);
    });
});
