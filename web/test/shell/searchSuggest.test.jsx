// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import {
    act, cleanup, fireEvent, render, screen, within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Search } from '../../src/shell/Search.jsx';

function renderSearch(props = {}) {
    return render(
        <Search
            network="testnet"
            client={{ read: vi.fn(async () => ({ data: [] })) }}
            {...props}
        />,
    );
}

function typeQuery(value) {
    fireEvent.change(screen.getByRole('combobox'), { target: { value } });
}

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe('header search suggestions', () => {
    it('renders one input and lists page matches with their menu trail and fuzzy ranking', () => {
        renderSearch();
        expect(screen.getByRole('search').querySelectorAll('input')).toHaveLength(1);
        typeQuery('valid');

        const listbox = screen.getByRole('listbox', { name: 'Search suggestions' });
        expect(within(listbox).getByRole('option', {
            name: /^Validators Network/,
        }).textContent)
            .toContain('Network › Validators & Consensus');

        typeQuery('sen');
        expect(within(listbox).getAllByRole('option')[0].textContent).toContain('Sends');
    });

    it('wraps arrow selection and opens the selected page', () => {
        const navigate = vi.fn();
        renderSearch({ navigate });
        typeQuery('valid');
        const input = screen.getByRole('combobox');

        fireEvent.keyDown(input, { key: 'ArrowUp' });
        expect(input.getAttribute('aria-activedescendant')).toBe('search-suggest-option-6');
        fireEvent.keyDown(input, { key: 'ArrowDown' });
        fireEvent.keyDown(input, { key: 'Enter' });

        expect(navigate).toHaveBeenCalledWith('/TBTC/validators');
    });

    it('runs the full search when Enter has no selection', () => {
        const navigate = vi.fn();
        renderSearch({ navigate });
        typeQuery('red duck');

        fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });

        expect(navigate).toHaveBeenCalledWith('/testnet/search/red%20duck');
    });

    it('closes on Escape and a click outside', () => {
        renderSearch();
        typeQuery('valid');
        expect(screen.getByRole('listbox')).toBeTruthy();

        fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' });
        expect(screen.queryByRole('listbox')).toBeNull();

        fireEvent.focus(screen.getByRole('combobox'));
        expect(screen.getByRole('listbox')).toBeTruthy();
        fireEvent.click(document.body);
        expect(screen.queryByRole('listbox')).toBeNull();
    });

    it('debounces token reads and reuses the settled query cache', async () => {
        vi.useFakeTimers();
        const read = vi.fn(async () => ({ data: [{ tick: 'XCHAIN' }] }));
        renderSearch({ client: { read }, coins: ['TBTC'] });

        ['X', 'XC', 'XCH', 'XCHA', 'XCHAI'].forEach(typeQuery);
        await act(async () => vi.advanceTimersByTimeAsync(350));

        expect(read).toHaveBeenCalledTimes(1);
        expect(read).toHaveBeenCalledWith(
            'typedSearch',
            { COIN: 'TBTC', QUERY: 'XCHAI', TYPE: 'token' },
            expect.objectContaining({ signal: expect.any(AbortSignal) }),
        );
        expect(screen.getByRole('option', { name: /XCHAIN TBTC/ })).toBeTruthy();

        typeQuery('XCHA');
        typeQuery('XCHAI');
        await act(async () => vi.advanceTimersByTimeAsync(350));
        expect(read).toHaveBeenCalledTimes(1);
    });

    it('omits failed and rate-limited token groups without hiding pages', async () => {
        vi.useFakeTimers();
        const error = Object.assign(new Error('limited'), { body: { code: 'RATE_LIMITED' } });
        const read = vi.fn(async () => { throw error; });
        renderSearch({ client: { read }, coins: ['TBTC'] });
        typeQuery('valid');
        await act(async () => vi.advanceTimersByTimeAsync(350));

        expect(screen.getByRole('option', { name: /^Validators Network/ })).toBeTruthy();
        expect(screen.getByRole('option', { name: 'Search for “valid”' })).toBeTruthy();
        expect(screen.queryByText(/limited|rate/i)).toBeNull();
        expect(screen.queryByText('Tokens')).toBeNull();
    });

    it('shows only the full-search row for address-shaped input', () => {
        const read = vi.fn();
        renderSearch({ client: { read } });
        typeQuery('1BoatSLRHtKNngkdXEeobR76b53LETtpyT');

        const options = screen.getAllByRole('option');
        expect(options).toHaveLength(1);
        expect(options[0].textContent).toBe(
            'Search for “1BoatSLRHtKNngkdXEeobR76b53LETtpyT”',
        );
        expect(read).not.toHaveBeenCalled();
    });

    it('removes focus outlines from the header input only', () => {
        const stylesheet = readFileSync(
            `${process.cwd()}/web/src/shell/shell.module.css`,
            'utf8',
        );
        const focusRule = stylesheet.match(
            /\.search input:focus,\s*\.search input:focus-visible\s*\{([^}]*)\}/,
        )?.[1] || '';

        expect(focusRule).toContain('outline: none !important');
        expect(focusRule).toContain('box-shadow: none !important');
    });
});
