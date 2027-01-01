// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { act, lazy } from 'react';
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
    composed: RouteView,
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
    window.sessionStorage.clear();
    window.history.replaceState(null, '', '/test-start');
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('Router', () => {
    it('redirects / to the default network', async () => {
        open('/');

        await waitFor(() => expect(window.location.pathname).toBe('/testnet'));
        expect(renderedRoute()).toMatchObject({ page: 'home', network: 'testnet' });
    });

    it('renders the redirect destination without a blank frame', () => {
        const events = new EventTarget();
        const replaceState = vi.fn();
        const browser = {
            addEventListener: events.addEventListener.bind(events),
            document,
            history: { replaceState },
            location: {
                hash: '',
                href: `${window.location.origin}/`,
                origin: window.location.origin,
                pathname: '/',
                search: '',
            },
            removeEventListener: events.removeEventListener.bind(events),
            sessionStorage: window.sessionStorage,
        };

        render(<Router config={config} routes={routes} browser={browser} />);

        expect(renderedRoute()).toMatchObject({ page: 'home', network: 'testnet' });
        expect(replaceState).toHaveBeenCalledWith(null, '', '/testnet');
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

    it('renders the top-level mempool for all chains on the selected network', () => {
        open('/mempool');
        expect(window.location.pathname).toBe('/testnet/mempool');
        expect(renderedRoute()).toMatchObject({
            page: 'composed',
            network: 'testnet',
            path: 'mempool',
        });
        expect(renderedRoute()).not.toHaveProperty('coin');

        cleanup();
        open('/TDOGE/mempool');
        expect(renderedRoute()).toMatchObject({
            page: 'composed',
            coin: 'TDOGE',
            network: 'testnet',
            path: 'mempool',
        });
    });

    it.each([
        ['?q=pepe&sort=price#saved', '?q=pepe&sort=price#saved'],
        ['?page=3&rows=10&at=5&cursor=c&q=pepe#saved', '?q=pepe#saved'],
        ['?page=3', ''],
        ['?q=a%20b%26c&q=d', '?q=a%20b%26c&q=d'],
        ['#saved', '#saved'],
        ['', ''],
    ])('keeps the query and the anchor of an old chain address, without its page: %s', async (from, to) => {
        for (const path of ['dispensers', 'tokens', 'dispensers/']) {
            open(`/TBTC/${path}${from}`);
            await waitFor(() => expect(window.location.pathname).toBe(`/testnet/${path.replace('/', '')}`));
            expect(`${window.location.search}${window.location.hash}`).toBe(to);
            expect(renderedRoute()).toMatchObject({ page: 'list', network: 'testnet' });
            cleanup();
        }
    });

    it('renders flagged lists at the network route and keeps the coin route of most', () => {
        open('/testnet/tokens');
        expect(renderedRoute()).toMatchObject({
            page: 'list',
            network: 'testnet',
            path: 'tokens',
        });
        expect(renderedRoute()).not.toHaveProperty('coin');

        cleanup();
        open('/TDOGE/orders');
        expect(renderedRoute()).toMatchObject({
            page: 'list',
            coin: 'TDOGE',
            network: 'testnet',
            path: 'orders',
        });
    });

    it.each(['dispensers', 'tokens'])('opens %s with every chain from an address that names one', (path) => {
        open(`/TDOGE/${path}?page=3&rows=10&at=5`);
        expect(renderedRoute()).toMatchObject({ page: 'list', network: 'testnet', path });
        expect(renderedRoute()).not.toHaveProperty('coin');
        expect(window.location.pathname + window.location.search).toBe(`/testnet/${path}`);

        cleanup();
        open(`/TLTC/${path}/`);
        expect(window.location.pathname).toBe(`/testnet/${path}`);

        cleanup();
        open(`/NOPE/${path}`);
        expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy();
    });

    it('does not expose an unflagged list at a network route', () => {
        open('/testnet/validators');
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
    ])('renders the %s static page content after its lazy load', async (
        staticPath,
        selector,
        text,
    ) => {
        window.history.replaceState(null, '', `/${staticPath}`);
        render(<Router config={config} />);

        expect(await screen.findByText(text, { selector })).toBeTruthy();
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

    it('routes a same-origin link without a document reload', async () => {
        const view = open('/mainnet');
        const pushState = vi.spyOn(window.history, 'pushState');
        const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
        const link = document.createElement('a');
        link.href = '/regtest';
        link.textContent = 'Regtest';
        view.container.append(link);

        expect(fireEvent.click(link)).toBe(false);

        await waitFor(() => expect(renderedRoute()).toMatchObject({ network: 'regtest' }));
        expect(pushState).toHaveBeenCalledWith(null, '', link.href);
        expect(scrollTo).toHaveBeenCalledWith(0, 0);
    });

    it('keeps the current page visible while a client-side route chunk loads', async () => {
        vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
        let finishLoad;
        const SlowStatic = lazy(() => new Promise((resolve) => {
            finishLoad = () => resolve({ default: RouteView });
        }));
        const view = open('/mainnet', { routes: { ...routes, static: SlowStatic } });
        const link = document.createElement('a');
        link.href = '/terms';
        link.textContent = 'Terms';
        view.container.append(link);

        fireEvent.click(link);

        expect(renderedRoute()).toMatchObject({ page: 'home', network: 'mainnet' });
        expect(screen.queryByLabelText('Loading page')).toBeNull();

        await act(async () => finishLoad());
        await waitFor(() => expect(renderedRoute()).toMatchObject({
            page: 'static',
            staticPath: 'terms',
        }));
    });

    it('scrolls to a cross-page hash after the destination renders', async () => {
        const scrollIntoView = vi.fn();
        function StaticWithAnchor() {
            return (
                <section
                    id="general-provisions"
                    ref={(element) => {
                        if (element) element.scrollIntoView = scrollIntoView;
                    }}
                >
                    General provisions
                </section>
            );
        }
        const view = open('/about', { routes: { ...routes, static: StaticWithAnchor } });
        const link = document.createElement('a');
        link.href = '/terms#general-provisions';
        link.textContent = 'General provisions';
        view.container.append(link);

        fireEvent.click(link);

        await waitFor(() => expect(scrollIntoView).toHaveBeenCalledOnce());
        expect(window.location.pathname).toBe('/terms');
        expect(window.location.hash).toBe('#general-provisions');
    });

    it('uses the parsed URL when routing an SVG anchor', async () => {
        vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
        const view = open('/mainnet');
        const pushState = vi.spyOn(window.history, 'pushState');
        const link = document.createElementNS('http://www.w3.org/2000/svg', 'a');
        link.setAttribute('href', '/regtest');
        view.container.append(link);

        fireEvent.click(link);

        await waitFor(() => expect(renderedRoute()).toMatchObject({ network: 'regtest' }));
        expect(pushState).toHaveBeenCalledWith(
            null,
            '',
            new URL('/regtest', window.location.origin).href,
        );
    });

    it('renders the page error state when a lazy route rejects', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const suppressError = (event) => event.preventDefault();
        window.addEventListener('error', suppressError);
        const failure = new Error('The route chunk is unavailable.');
        const BrokenRoute = lazy(() => Promise.reject(failure));

        open('/mainnet', { routes: { ...routes, home: BrokenRoute } });

        expect(await screen.findByRole('heading', { name: 'Could not load this page' }))
            .toBeTruthy();
        expect(screen.getByText('The route chunk is unavailable.')).toBeTruthy();
        window.removeEventListener('error', suppressError);
    });

    it('reloads once for a preload failure, then renders the page error state', async () => {
        const events = new EventTarget();
        const reload = vi.fn();
        const location = {
            hash: '',
            href: `${window.location.origin}/mainnet`,
            origin: window.location.origin,
            pathname: '/mainnet',
            reload,
            search: '',
        };
        const browser = {
            addEventListener: events.addEventListener.bind(events),
            dispatchEvent: events.dispatchEvent.bind(events),
            document,
            history: window.history,
            location,
            removeEventListener: events.removeEventListener.bind(events),
            sessionStorage: window.sessionStorage,
        };
        render(<Router config={config} routes={routes} browser={browser} />);
        const failure = new Error('The deployed chunk no longer exists.');
        const first = new Event('vite:preloadError', { cancelable: true });
        first.payload = failure;

        act(() => browser.dispatchEvent(first));

        expect(first.defaultPrevented).toBe(true);
        expect(reload).toHaveBeenCalledOnce();
        expect(window.sessionStorage.getItem('xchain-explorer-preload-reload'))
            .toBe(location.href);

        const second = new Event('vite:preloadError', { cancelable: true });
        second.payload = failure;
        act(() => browser.dispatchEvent(second));

        expect(reload).toHaveBeenCalledOnce();
        expect(await screen.findByRole('heading', { name: 'Could not load this page' }))
            .toBeTruthy();
        expect(screen.getByText('The deployed chunk no longer exists.')).toBeTruthy();
    });

    it('routes a known page whose identifier contains a dot', async () => {
        const view = open('/mainnet');
        vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
        const link = document.createElement('a');
        link.href = '/TBTC/token/DOGE.BRIDGEQA';
        link.textContent = 'Dotted token';
        view.container.append(link);

        fireEvent.click(link);

        await waitFor(() => expect(renderedRoute()).toMatchObject({
            page: 'token',
            id: 'DOGE.BRIDGEQA',
        }));
    });

    it.each([
        ['non-primary button', '/regtest', { button: 1 }, {}],
        ['ctrl click', '/regtest', { ctrlKey: true }, {}],
        ['meta click', '/regtest', { metaKey: true }, {}],
        ['shift click', '/regtest', { shiftKey: true }, {}],
        ['alt click', '/regtest', { altKey: true }, {}],
        ['alternate target', '/regtest', {}, { target: '_blank' }],
        ['download', '/regtest', {}, { download: '' }],
        ['external origin', 'https://example.com/regtest', {}, {}],
        ['hash-only link', '#section', {}, {}],
        ['same-page hash', '/mainnet#section', {}, {}],
        ['API endpoint', '/TBTC/api/network', {}, {}],
        ['icon endpoint', '/icon/TBTC/XCHAIN.png', {}, {}],
        ['relay endpoint', '/relay', {}, {}],
        ['extension-bearing file', '/openapi.json', {}, {}],
        ['unknown path', '/not-an-explorer-route', {}, {}],
    ])('leaves %s to the browser', (label, href, eventInit, attributes) => {
        const view = open('/mainnet');
        const pushState = vi.spyOn(window.history, 'pushState');
        const link = document.createElement('a');
        link.href = href;
        link.textContent = label;
        for (const [name, value] of Object.entries(attributes)) link.setAttribute(name, value);
        view.container.append(link);
        document.addEventListener('click', (event) => event.preventDefault(), { once: true });

        fireEvent.click(link, eventInit);

        expect(pushState).not.toHaveBeenCalled();
        expect(window.location.pathname).toBe('/mainnet');
    });

    it('renders the previous route after browser back', async () => {
        open('/mainnet');
        expect(renderedRoute()).toMatchObject({ network: 'mainnet' });

        window.history.pushState(null, '', '/regtest');
        window.dispatchEvent(new PopStateEvent('popstate'));
        await waitFor(() => expect(renderedRoute()).toMatchObject({ network: 'regtest' }));

        window.history.back();
        await waitFor(() => expect(renderedRoute()).toMatchObject({ network: 'mainnet' }));
    });
});
