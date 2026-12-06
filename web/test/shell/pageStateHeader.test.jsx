// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { NotFound } from '../../src/shell/NotFound.jsx';
import { PageState } from '../../src/shell/PageState.jsx';
import { Search } from '../../src/shell/Search.jsx';
import { DetailPage } from '../../src/templates/DetailPage.jsx';

afterEach(cleanup);

function expectPageHeader(container, title) {
    const heading = screen.getByRole('heading', { level: 1, name: title });
    expect(heading.closest('header')).toBeTruthy();
    expect(heading.closest('main')).toBe(container.querySelector('main'));
    expect(container.querySelectorAll('h1')).toHaveLength(1);
}

const detailConfig = {
    type: 'thing',
    endpoint: 'thing',
    params: (query) => ({ QUERY: query }),
    header: (data) => ({ title: data.title }),
    tabs: [],
};

describe('page state headers', () => {
    it('renders the not-found state with one page header and the shared actions', () => {
        const notFound = render(<NotFound />);
        const expectedHrefs = {
            home: screen.getByRole('link', { name: 'Go to the home page' }).getAttribute('href'),
            search: screen.getByRole('link', { name: 'Search the explorer' }).getAttribute('href'),
        };
        notFound.unmount();

        const { container } = render(
            <main>
                <Search network="testnet" navigate={() => {}} />
                <PageState notFound />
            </main>,
        );

        expectPageHeader(container, 'Page not found');
        expect(screen.getByText('The requested record does not exist on this chain.')).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Go to the home page' }).getAttribute('href'))
            .toBe(expectedHrefs.home);
        expect(screen.getByRole('link', { name: 'Search the explorer' }).getAttribute('href'))
            .toBe(expectedHrefs.search);

        fireEvent.click(screen.getByRole('link', { name: 'Search the explorer' }));

        expect(document.activeElement).toBe(
            screen.getByRole('combobox', { name: 'Search the explorer' }),
        );
    });

    it('renders the error state with one page header inside main and retries', () => {
        const onRetry = vi.fn();
        const { container } = render(
            <main>
                <PageState error={new Error('Offline')} onRetry={onRetry} />
            </main>,
        );

        expectPageHeader(container, 'Could not load this page');
        expect(screen.getByText('Offline')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it('keeps detail error states inside the detail main frame', async () => {
        const client = { read: vi.fn().mockRejectedValue(new Error('Detail offline')) };
        const { container } = render(
            <DetailPage
                coin="TBTC"
                type="thing"
                query="1"
                client={client}
                pageConfig={detailConfig}
            />,
        );

        await screen.findByText('Detail offline');
        expectPageHeader(container, 'Could not load this page');
    });

    it('retries a failed detail request', async () => {
        const client = {
            read: vi.fn()
                .mockRejectedValueOnce(new Error('Detail offline'))
                .mockResolvedValueOnce({ title: 'Recovered detail' }),
        };
        render(
            <DetailPage
                coin="TBTC"
                type="thing"
                query="1"
                client={client}
                pageConfig={detailConfig}
            />,
        );

        fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

        await waitFor(() => expect(client.read).toHaveBeenCalledTimes(2));
        expect(await screen.findByRole('heading', { name: 'Recovered detail' })).toBeTruthy();
    });

    it('uses the shared page header for an unknown route', () => {
        const { container } = render(<NotFound />);

        expectPageHeader(container, 'Page not found');
    });
});
