// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    act, cleanup, fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Footer } from '../../src/shell/Footer.jsx';
import { Header } from '../../src/shell/Header.jsx';
import { PageState } from '../../src/shell/PageState.jsx';
import { Search } from '../../src/shell/Search.jsx';
import { SearchResults } from '../../src/shell/SearchResults.jsx';
import { NETWORK_STORAGE_KEY } from '../../src/shell/networkMemory.js';

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe('explorer shell', () => {
    it('renders every header part and the ruled footer copy', () => {
        render(
            <>
                <Header
                    config={{ legacyBase: 'https://legacy.example' }}
                    network="testnet"
                    page="token"
                    coin="TDOGE"
                    navigate={vi.fn()}
                />
                <Footer network="testnet" legacyBase="https://legacy.example" />
            </>,
        );

        const header = within(screen.getByRole('banner'));
        expect(header.getByRole('link', { name: 'XChain Explorer' })).toBeTruthy();
        const primary = screen.getByRole('navigation', { name: 'Primary navigation' });
        expect(within(primary).queryAllByRole('link')).toHaveLength(0);
        ['Blockchain', 'Trade', 'Network', 'Developers'].forEach((label) => {
            expect(header.getByRole('button', { name: label }).querySelector('svg'))
                .toBeTruthy();
        });
        expect(header.getByRole('link', { name: 'About' }).querySelector('svg')).toBeTruthy();
        expect(header.getByRole('combobox', { name: 'Search the explorer' })).toBeTruthy();
        expect(header.getByRole('button', { name: 'Settings' })).toBeTruthy();
        expect(screen.queryByRole('radiogroup', { name: 'Network' })).toBeNull();
        expect(screen.queryByText('EN')).toBeNull();
        expect(screen.getByText(
            '© 2025–2027 Dankest, LLC.',
        )).toBeTruthy();
        expect(screen.getByRole('link', {
            name: 'XChain is a trademark of Dankest, LLC',
        }).getAttribute('href')).toBe('https://dankest.llc');
    });

    it('remembers a network pick from settings and goes to its unified home', () => {
        const values = new Map();
        const storage = {
            getItem: (key) => values.get(key) ?? null,
            setItem: (key, value) => values.set(key, value),
        };
        const navigate = vi.fn();
        render(
            <Header
                network="testnet"
                storage={storage}
                navigate={navigate}
            />,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
        fireEvent.click(screen.getByRole('combobox', { name: 'Network' }));
        fireEvent.click(screen.getByRole('option', { name: 'Regtest' }));
        expect(values.get(NETWORK_STORAGE_KEY)).toBe('regtest');
        expect(navigate).toHaveBeenCalledWith('/regtest');
    });

    it('submits a trimmed and encoded unified search route', () => {
        const navigate = vi.fn();
        render(<Search network="mainnet" navigate={navigate} />);

        fireEvent.change(screen.getByRole('combobox', {
            name: 'Search the explorer',
        }), { target: { value: '  RED DUCK  ' } });
        fireEvent.submit(screen.getByRole('search'));

        expect(navigate).toHaveBeenCalledWith('/mainnet/search/RED%20DUCK');
    });
});

describe('search results', () => {
    it('groups an exact tick by chain and keeps other token matches separate', async () => {
        const read = vi.fn(async (name, params, options) => {
            if (name === 'search') {
                expect(options).toEqual({ query: { view: 'summary' } });
                return { totals: { tokens: params.COIN === 'TLTC' ? 0 : 2 } };
            }
            if (name === 'typedSearch') {
                expect(options).toEqual({ query: { limit: 25, view: 'summary' } });
                return { data: [
                    { tick: 'XCHAIN', description: 'Gas token' },
                    { tick: 'OTHER', description: 'Other token' },
                ] };
            }
            if (name === 'token') {
                return { info: { description: 'Gas token' }, supply: { current: '1000' } };
            }
            if (name === 'tokenHolders') return { data: [], total: 1 };
            if (name === 'tokenMarkets') return { data: [] };
            throw new Error(`Unexpected read ${name}`);
        });

        render(
            <SearchResults
                network="testnet"
                query="XCHAIN"
                client={{ read }}
                navigate={vi.fn()}
            />,
        );

        const best = await screen.findByRole('region', { name: 'Best match' });
        const bestLinks = within(best).getAllByRole('link', { name: /Token XCHAIN, Open on/ });
        expect(bestLinks.map((link) => link.getAttribute('href'))).toEqual([
            '/TBTC/token/XCHAIN',
            '/TDOGE/token/XCHAIN',
        ]);
        expect(within(best).getByText('TBTC')).toBeTruthy();
        expect(within(best).getByText('TDOGE')).toBeTruthy();

        const tokens = screen.getByRole('region', { name: 'Tokens' });
        expect(within(tokens).getAllByRole('link', { name: 'OTHER' })
            .map((link) => link.getAttribute('href'))).toEqual([
            '/TBTC/token/OTHER',
            '/TDOGE/token/OTHER',
        ]);
        expect(within(tokens).getByText('TBTC')).toBeTruthy();
        expect(within(tokens).getByText('TDOGE')).toBeTruthy();
        expect(read).toHaveBeenCalledTimes(11);
    });

    it('opens the page when all chains produce exactly one match', async () => {
        const navigate = vi.fn();
        const read = vi.fn(async (name, params) => {
            if (name === 'search') {
                return { totals: { transactions: params.COIN === 'TBTC' ? 1 : 0 } };
            }
            return { data: [{ hash: 'abc123' }] };
        });

        render(
            <SearchResults
                network="testnet"
                query="abc123"
                client={{ read }}
                navigate={navigate}
            />,
        );

        await waitFor(() => expect(navigate).toHaveBeenCalledWith('/TBTC/tx/abc123'));
    });

    it('keeps successful results and identifies a failed chain', async () => {
        const read = vi.fn(async (name, params) => {
            if (name === 'search' && params.COIN === 'TDOGE') throw new Error('offline');
            if (name === 'search') return { totals: { tokens: params.COIN === 'TBTC' ? 1 : 0 } };
            return { data: [{ tick: 'XCHAIN' }] };
        });

        render(
            <SearchResults
                network="testnet"
                query="XCHAIN"
                client={{ read }}
                navigate={vi.fn()}
            />,
        );

        const failures = await screen.findByRole('list', { name: 'Unavailable chains' });
        expect(failures.textContent).toContain('TDOGE unavailable');
        expect(screen.getByRole('link', { name: /Token XCHAIN/ })).toBeTruthy();
    });
});

describe('page state', () => {
    it('provides a loader and a 404 state', async () => {
        vi.useFakeTimers();
        const { container, rerender } = render(<PageState loading />);

        await act(async () => {
            await vi.advanceTimersByTimeAsync(250);
        });

        expect(screen.getByRole('progressbar')).toBeTruthy();
        expect(container.querySelector('img[src*="xchain-boot-logo"]')).toBeTruthy();

        rerender(<PageState notFound />);
        expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy();
    });

    it('counts down a rate limit', async () => {
        vi.useFakeTimers();
        render(<PageState rateLimitSeconds={2} />);
        expect(screen.getByText('Try again in 2 seconds.')).toBeTruthy();

        await vi.advanceTimersByTimeAsync(1000);
        expect(screen.getByText('Try again in 1 second.')).toBeTruthy();
    });
});
