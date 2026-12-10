// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen } from '@testing-library/react';
import { Suspense } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { preloadInitialRoute, Router } from '../../src/shell/Router.jsx';
import { lazyNamed } from '../../src/shell/lazyPage.js';

const CONFIG = {
    defaultNetwork: 'testnet',
    legacyBase: 'https://explorer.xchain.io',
};

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('first-paint route preload', () => {
    it('renders a preloaded lazy page on the first render without its fallback', async () => {
        function ReadyPage() {
            return <h1>Ready on first paint</h1>;
        }
        const Page = lazyNamed(vi.fn(async () => ({ ReadyPage })), 'ReadyPage');
        await Page.preload();

        render(
            <Suspense fallback={<p>Lazy fallback</p>}>
                <Page />
            </Suspense>,
        );

        expect(screen.getByRole('heading', { name: 'Ready on first paint' })).toBeTruthy();
        expect(screen.queryByText('Lazy fallback')).toBeNull();
    });

    it('shows the existing route error state after a failed preload', async () => {
        const failure = new Error('The preloaded chunk is unavailable.');
        const load = vi.fn(() => Promise.reject(failure));
        const BrokenPage = lazyNamed(load, 'BrokenPage');
        await expect(BrokenPage.preload()).rejects.toBe(failure);
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const suppressError = (event) => event.preventDefault();
        window.addEventListener('error', suppressError);
        window.history.replaceState(null, '', '/mainnet');

        render(<Router config={CONFIG} routes={{ home: BrokenPage }} />);

        expect(await screen.findByRole('heading', { name: 'Could not load this page' }))
            .toBeTruthy();
        expect(screen.getByText('The preloaded chunk is unavailable.')).toBeTruthy();
        expect(load).toHaveBeenCalledTimes(2);
        window.removeEventListener('error', suppressError);
    });

    it('skips preload for an unknown route', () => {
        const home = vi.fn();
        const list = vi.fn();

        const request = preloadInitialRoute(
            new URL('https://explorer.test/not-an-explorer-route'),
            CONFIG,
            null,
            { home, list },
        );

        expect(request).toBeNull();
        expect(home).not.toHaveBeenCalled();
        expect(list).not.toHaveBeenCalled();
    });

    it('waits for config only when the route kind depends on it', () => {
        const home = vi.fn(() => Promise.resolve());
        const location = new URL('https://explorer.test/');

        expect(preloadInitialRoute(location, null, null, { home })).toBeNull();
        expect(home).not.toHaveBeenCalled();

        expect(preloadInitialRoute(location, CONFIG, null, { home })).toBeInstanceOf(Promise);
        expect(home).toHaveBeenCalledOnce();
        expect(home.mock.calls[0][0]).toMatchObject({ page: 'home', network: 'testnet' });
    });
});
