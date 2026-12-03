// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import partStyles from '../../src/parts/parts.module.css';
import { NotFound } from '../../src/shell/NotFound.jsx';
import { Search } from '../../src/shell/Search.jsx';

afterEach(cleanup);

describe('NotFound', () => {
    it('renders the page heading and explanation inside main', () => {
        const { container } = render(<NotFound />);

        const heading = screen.getByRole('heading', { level: 1, name: 'Page not found' });
        expect(heading.closest('main')).toBe(container.querySelector('main'));
        expect(container.querySelectorAll('h1')).toHaveLength(1);
        expect(screen.getByText('This page does not exist on the XChain Explorer.')).toBeTruthy();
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

    it('styles both links as view buttons', () => {
        render(<NotFound />);

        expect(screen.getByRole('link', { name: 'Go to the home page' }).classList)
            .toContain(partStyles.viewButton);
        expect(screen.getByRole('link', { name: 'Search the explorer' }).classList)
            .toContain(partStyles.viewButton);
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

    it('does nothing when there is no search form', () => {
        render(<NotFound />);

        expect(() => {
            fireEvent.click(screen.getByRole('link', { name: 'Search the explorer' }));
        }).not.toThrow();
    });
});
