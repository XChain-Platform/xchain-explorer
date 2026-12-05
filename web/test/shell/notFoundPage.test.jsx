// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import partStyles from '../../src/parts/parts.module.css';
import { NotFound } from '../../src/shell/NotFound.jsx';
import { Search } from '../../src/shell/Search.jsx';

afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
});

describe('NotFound', () => {
    it('renders the page heading, explanation, and requested path inside main', () => {
        window.history.replaceState(null, '', '/testnet/no-such-page');
        const { container } = render(<NotFound network="testnet" />);

        const heading = screen.getByRole('heading', { level: 1, name: 'Page not found' });
        expect(heading.closest('main')).toBe(container.querySelector('main'));
        expect(container.querySelectorAll('h1')).toHaveLength(1);
        expect(screen.getByText('This page does not exist on the XChain Explorer.')).toBeTruthy();
        const path = screen.getByText('/testnet/no-such-page');
        expect(path.getAttribute('title')).toBe('/testnet/no-such-page');
    });

    it('submits a search to the supplied network', () => {
        render(<NotFound network="testnet" />);

        const input = screen.getByPlaceholderText('Address, token, tx or block');
        fireEvent.change(input, { target: { value: 'XCHAIN' } });
        fireEvent.submit(input.closest('form'));

        expect(window.location.pathname).toBe('/testnet/search/XCHAIN');
    });

    it('links home to the supplied network', () => {
        render(<NotFound network="testnet" />);

        expect(screen.getByRole('link', { name: 'Go to the home page' }).getAttribute('href'))
            .toBe('/testnet');
    });

    it('links home to the root when there is no network', () => {
        render(<NotFound />);

        expect(screen.getByRole('link', { name: 'Go to the home page' }).getAttribute('href'))
            .toBe('/');
    });

    it('links every popular page to the supplied network', () => {
        render(<NotFound network="testnet" />);

        for (const page of ['Tokens', 'Actions', 'Markets', 'Validators']) {
            expect(screen.getByRole('link', { name: page }).getAttribute('href'))
                .toBe(`/testnet/${page.toLowerCase()}`);
        }
    });

    it('keeps both action links as separate view buttons in a gapped container', () => {
        render(<NotFound />);

        const home = screen.getByRole('link', { name: 'Go to the home page' });
        const search = screen.getByRole('link', { name: 'Search the explorer' });
        expect(home).not.toBe(search);
        expect(home.parentElement).toBe(search.parentElement);
        expect(getComputedStyle(home.parentElement).gap).not.toBe('');
        expect(home.classList).toContain(partStyles.viewButton);
        expect(search.classList).toContain(partStyles.viewButton);
    });

    it('focuses the explorer search combobox', () => {
        render(
            <>
                <Search network="testnet" navigate={() => {}} />
                <NotFound />
            </>,
        );

        fireEvent.click(screen.getByRole('link', { name: 'Search the explorer' }));

        expect(document.activeElement).toBe(
            screen.getByRole('combobox', { name: 'Search the explorer' }),
        );
    });

    it('guards document access when rendered without a browser document', () => {
        expect(() => render(<NotFound network="testnet" doc={null} />)).not.toThrow();

        expect(() => {
            fireEvent.click(screen.getByRole('link', { name: 'Search the explorer' }));
            fireEvent.submit(screen.getByRole('search'));
        }).not.toThrow();
    });
});
