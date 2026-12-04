// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NETWORK_STORAGE_KEY, Router } from '../../src/shell/Router.jsx';

const config = {
    defaultNetwork: 'testnet',
    legacyBase: 'https://explorer.xchain.io',
};

function RouteView(props) {
    return <output data-testid="route">{JSON.stringify(props)}</output>;
}

const routes = {
    action: RouteView,
    address: RouteView,
    home: RouteView,
    list: RouteView,
    search: RouteView,
    static: RouteView,
    token: RouteView,
    tx: RouteView,
};

function open(pathname, props = {}) {
    window.history.replaceState(null, '', pathname);
    return render(<Router config={config} routes={routes} {...props} />);
}

function renderedRoute() {
    return JSON.parse(screen.getByTestId('route').textContent);
}

beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/test-start');
});

afterEach(cleanup);

describe('Router', () => {
    it('redirects / to the default network', async () => {
        open('/');

        await waitFor(() => expect(window.location.pathname).toBe('/testnet'));
        expect(renderedRoute()).toMatchObject({ page: 'home', network: 'testnet' });
    });

    it('redirects / to the remembered network', async () => {
        window.localStorage.setItem(NETWORK_STORAGE_KEY, 'regtest');
        open('/');

        await waitFor(() => expect(window.location.pathname).toBe('/regtest'));
        expect(renderedRoute()).toMatchObject({ page: 'home', network: 'regtest' });
    });

    it.each(['mainnet', 'testnet', 'regtest'])('renders the %s home route', (network) => {
        open(`/${network}`);
        expect(renderedRoute()).toMatchObject({ page: 'home', network });
    });

    it('renders flagged lists at the network route and keeps their coin route', () => {
        open('/testnet/tokens');
        expect(renderedRoute()).toMatchObject({
            page: 'list',
            network: 'testnet',
            path: 'tokens',
        });
        expect(renderedRoute()).not.toHaveProperty('coin');

        cleanup();
        open('/TDOGE/tokens');
        expect(renderedRoute()).toMatchObject({
            page: 'list',
            coin: 'TDOGE',
            network: 'testnet',
            path: 'tokens',
        });
    });

    it('does not expose an unflagged list at a network route', () => {
        open('/testnet/collectibles');
        expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy();
    });

    it('renders a decoded search route', () => {
        open('/testnet/search/VELVET%20DUCK');
        expect(renderedRoute()).toMatchObject({
            page: 'search',
            network: 'testnet',
            query: 'VELVET DUCK',
        });
    });

    it.each(['about', 'api', 'privacy', 'terms'])(
        'renders the top-level %s route',
        (staticPath) => {
            open(`/${staticPath}`);
            expect(renderedRoute()).toMatchObject({ page: 'static', staticPath });
        },
    );

    it.each([
        ['about', 'h1', 'About XChain'],
        ['privacy', 'h1', 'Privacy Policy'],
        ['terms', 'h1', 'Terms of Use'],
    ])('renders the %s static page content', (staticPath, selector, text) => {
        window.history.replaceState(null, '', `/${staticPath}`);
        render(<Router config={config} />);

        expect(screen.getByText(text, { selector })).toBeTruthy();
    });

    it.each([
        ['action', '567'],
        ['token', 'VELVETDUCK'],
        ['address', 'tb1qexample'],
        ['tx', 'abc123'],
    ])('renders a coin %s route', (page, id) => {
        open(`/TDOGE/${page}/${id}`);
        expect(renderedRoute()).toMatchObject({ page, id, coin: 'TDOGE', network: 'testnet' });
    });

    it('renders the coin Terms route', () => {
        open('/TDOGE/terms');
        expect(renderedRoute()).toMatchObject({
            page: 'static',
            staticPath: 'terms',
            coin: 'TDOGE',
            network: 'testnet',
        });
    });

    it.each([
        ['/BTC', '/mainnet'],
        ['/TDOGE/transaction/abc123', '/TDOGE/tx/abc123'],
    ])('maps the old URL %s to %s', async (oldPath, newPath) => {
        open(oldPath);

        await waitFor(() => expect(window.location.pathname).toBe(newPath));
        expect(screen.getByTestId('route')).toBeTruthy();
    });

    it('renders not-found for another old coin page without replacing location', () => {
        const replaceLocation = vi.fn();
        open('/TBTC/assets?offset=25', { replaceLocation });

        expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy();
        expect(replaceLocation).not.toHaveBeenCalled();
    });

    it('does not replace an old page when legacyBase is the current origin', () => {
        const replaceLocation = vi.fn();
        open('/TBTC/assets', {
            config: { ...config, legacyBase: window.location.origin },
            replaceLocation,
        });

        expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy();
        expect(replaceLocation).not.toHaveBeenCalled();
    });

    it('renders not-found for an unknown coin', () => {
        open('/XBTC/token/UNKNOWN');
        expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy();
        expect(
            screen.getByRole('link', { name: 'Go to the home page' }).getAttribute('href'),
        ).toBe('/');
    });

    it('updates the page after history navigation', async () => {
        open('/mainnet');
        expect(renderedRoute()).toMatchObject({ network: 'mainnet' });

        window.history.pushState(null, '', '/regtest');
        window.dispatchEvent(new PopStateEvent('popstate'));

        await waitFor(() => {
            expect(renderedRoute()).toMatchObject({ network: 'regtest' });
        });
    });
});
