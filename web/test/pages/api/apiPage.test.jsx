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
    cleanup, fireEvent, render, screen, waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiPage } from '../../../src/pages/api/ApiPage.jsx';

const openapi = {
    openapi: '3.0.0',
    paths: {
        blocks: { get: { tags: ['Core'] } },
        token: { get: { tags: ['Tokens'] } },
    },
};

let destroy;
let layoutActions;

beforeEach(() => {
    destroy = vi.fn();
    layoutActions = { show: vi.fn() };
    window.SwaggerUIBundle = Object.assign(
        vi.fn(() => ({ destroy, layoutActions })),
        {
            presets: { apis: 'apis-preset' },
            plugins: { DownloadUrl: 'download-plugin' },
        },
    );
    window.SwaggerUIStandalonePreset = 'standalone-preset';
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    document.head.querySelector('link[href="/css/swagger-ui.css"]')?.remove();
    delete window.SwaggerUIBundle;
    delete window.SwaggerUIStandalonePreset;
    delete window.ui;
});

describe('ApiPage', () => {
    it('renders the wired layout when no API client is provided', async () => {
        const fetch = vi.fn().mockResolvedValue({
            json: vi.fn().mockResolvedValue(openapi),
        });
        vi.stubGlobal('fetch', fetch);

        const { container } = render(<ApiPage network="testnet" />);

        const heroHeading = screen.getByRole('heading', {
            level: 1,
            name: 'The API behind the XChain SDK and the XChain wallet.',
        });
        expect(heroHeading.closest('header')).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Use the XChain SDK' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'What you can read' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Reference' })).toBeTruthy();
        expect(screen.queryByRole('heading', { name: 'API' })).toBeNull();
        expect(container.querySelector('main')).toHaveProperty('children.length', 4);

        await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
        await waitFor(() => expect(window.SwaggerUIBundle).toHaveBeenCalledWith(
            expect.objectContaining({ spec: openapi }),
        ));
        expect(fetch).toHaveBeenCalledWith('/openapi.json');
    });

    it('loads and renders the four API sections in order', async () => {
        const fetch = vi.fn().mockResolvedValue({
            json: vi.fn().mockResolvedValue(openapi),
        });
        const client = {
            read: vi.fn().mockResolvedValue({ runtime: '2ms', info: { tick: 'XCHAIN' } }),
        };
        vi.stubGlobal('fetch', fetch);

        const { container } = render(<ApiPage network="testnet" client={client} />);

        expect(screen.getAllByText('...')).toHaveLength(2);
        expect(screen.getByRole('heading', { name: 'Reference' })).toBeTruthy();

        await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
        await waitFor(() => expect(client.read).toHaveBeenCalledOnce());
        await waitFor(() => expect(window.SwaggerUIBundle.mock.calls.some(
            ([options]) => options.spec === openapi,
        )).toBe(true));

        expect(fetch).toHaveBeenCalledWith('/openapi.json');
        expect(client.read).toHaveBeenCalledWith('token', {
            COIN: 'TBTC',
            QUERY: 'XCHAIN',
        });
        expect(screen.getByText('2 endpoints in 2 groups')).toBeTruthy();
        const swaggerOptions = window.SwaggerUIBundle.mock.calls.map(([options]) => options);
        expect(swaggerOptions.find(({ spec }) => spec === openapi)?.spec).toBe(openapi);
        for (const options of swaggerOptions) expect(options).not.toHaveProperty('url');
        expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
            'The API behind the XChain SDK and the XChain wallet.',
            'Use the XChain SDK',
            'Call the REST API directly',
            'Chain in the path',
            'Lists page',
            'Errors',
            'Live events',
            'What you can read',
            'Reference',
        ]);
        expect(container.querySelector('main > :first-child').textContent)
            .toContain('XCHAIN EXPLORER API');

        fireEvent.click(screen.getByRole('button', { name: /Tokens/ }));
        expect(layoutActions.show).toHaveBeenCalledWith(['operations-tag', 'Tokens'], true);
    });
});
