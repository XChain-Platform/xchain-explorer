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
    Component, startTransition, Suspense, useEffect, useRef, useState,
} from 'react';
import endpoints from '../api/endpoints.json';
import { btcCoin, networkOf } from '../api/networks.js';
import { listConfig } from '../templates/listRegistry.js';
import { resolveLocation } from './legacy.js';
import { lazyNamed } from './lazyPage.js';
import { NotFound } from './NotFound.jsx';
import { PREFERENCES_EVENT } from './preferences.js';
import { urlStateOwned } from './urlState.js';
import { LoadingState, PageState } from './PageState.jsx';

export const NETWORK_STORAGE_KEY = 'xchain-explorer-network';
const PRELOAD_RELOAD_KEY = 'xchain-explorer-preload-reload';
// Pages that always show every chain; only the chain setting narrows them.
const ALL_CHAIN_PAGES = new Set(['dispensers', 'tokens']);
// What a list keeps in its address to name one of its pages.
const LIST_PAGE_PARAMS = new Set(['page', 'rows', 'at', 'cursor']);

class RouteErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { error: null };
    }

    static getDerivedStateFromError(error) {
        return { error };
    }

    componentDidUpdate(previous) {
        if (this.state.error && previous.resetKey !== this.props.resetKey) {
            this.setState({ error: null });
        }
    }

    render() {
        if (this.state.error) return <PageState error={this.state.error} />;
        return this.props.children;
    }
}

function RouteReady({ browser, revision, scrollTarget, children }) {
    useEffect(() => {
        if (storedPreloadUrl(browser.sessionStorage) === browser.location.href) {
            forgetPreloadUrl(browser.sessionStorage);
        }
        const hash = scrollTarget.current;
        scrollTarget.current = null;
        if (hash === '') {
            browser.scrollTo?.(0, 0);
            return;
        }
        if (!hash) return;

        let name;
        try {
            name = decodeURIComponent(hash.slice(1));
        } catch {
            name = hash.slice(1);
        }
        const target = browser.document.getElementById(name)
            || browser.document.getElementsByName(name)[0];
        target?.scrollIntoView();
    }, [browser, revision, scrollTarget]);

    return children;
}

const AboutPage = lazyNamed(() => import('../pages/about/AboutPage.jsx'), 'AboutPage');
const ActionPage = lazyNamed(() => import('../pages/action/ActionPage.jsx'), 'ActionPage');
const AddressPage = lazyNamed(() => import('../pages/address/AddressPage.jsx'), 'AddressPage');
const AnchorRowsPage = lazyNamed(
    () => import('../pages/anchorRows/AnchorRowsPage.jsx'),
    'AnchorRowsPage',
);
const ApiPage = lazyNamed(() => import('../pages/api/ApiPage.jsx'), 'ApiPage');
const HomePage = lazyNamed(() => import('../pages/home/HomePage.jsx'), 'HomePage');
const ShopPage = lazyNamed(() => import('../pages/shop/ShopPage.jsx'), 'ShopPage');
const TokenPage = lazyNamed(() => import('../pages/token/TokenPage.jsx'), 'TokenPage');
const TransactionPage = lazyNamed(() => import('../pages/tx/TransactionPage.jsx'), 'TransactionPage');
const StyleGuidePage = lazyNamed(
    () => import('../style-guide/StyleGuidePage.jsx'),
    'StyleGuidePage',
);
const ComposedPage = lazyNamed(() => import('../templates/composed.js'), 'ComposedPage');
const DetailPage = lazyNamed(() => import('../templates/DetailPage.jsx'), 'DetailPage');
const ListPage = lazyNamed(() => import('../templates/ListPage.jsx'), 'ListPage');
const StaticPage = lazyNamed(() => import('../templates/StaticPage.jsx'), 'StaticPage');
const SearchResults = lazyNamed(() => import('./SearchResults.jsx'), 'SearchResults');

function StaticRoute(props) {
    if (props.staticPath === 'api' || props.staticPath === 'about') {
        const remembered = storedNetwork(props.storage);
        const network = btcCoin(remembered) === null ? props.config.defaultNetwork : remembered;
        if (props.staticPath === 'api') {
            return <ApiPage network={network} client={props.client} />;
        }
        return <AboutPage network={network} client={props.client} />;
    }
    return <StaticPage staticPath={props.staticPath} />;
}

const DEFAULT_ROUTES = Object.freeze({
    action: ActionPage,
    address: AddressPage,
    anchorRows: AnchorRowsPage,
    composed: ComposedPage,
    detail: DetailPage,
    home: HomePage,
    list: ListPage,
    search: SearchResults,
    shop: ShopPage,
    static: StaticRoute,
    styleguide: StyleGuidePage,
    token: TokenPage,
    tx: TransactionPage,
});

const DEFAULT_PRELOADERS = Object.freeze({
    action: () => ActionPage.preload(),
    address: () => AddressPage.preload(),
    anchorRows: () => AnchorRowsPage.preload(),
    composed: () => ComposedPage.preload(),
    detail: () => DetailPage.preload(),
    home: () => HomePage.preload(),
    list: () => ListPage.preload(),
    search: () => SearchResults.preload(),
    shop: () => ShopPage.preload(),
    static: (route) => {
        if (route.staticPath === 'api') return ApiPage.preload();
        if (route.staticPath === 'about') return AboutPage.preload();
        return StaticPage.preload();
    },
    styleguide: () => StyleGuidePage.preload(),
    token: () => TokenPage.preload(),
    tx: () => TransactionPage.preload(),
});

function storedNetwork(storage) {
    try {
        return storage?.getItem(NETWORK_STORAGE_KEY);
    } catch {
        return null;
    }
}

function storedPreloadUrl(storage) {
    try {
        return storage?.getItem(PRELOAD_RELOAD_KEY);
    } catch {
        return null;
    }
}

function rememberPreloadUrl(storage, url) {
    try {
        storage?.setItem(PRELOAD_RELOAD_KEY, url);
    } catch {
        return false;
    }
    return true;
}

function forgetPreloadUrl(storage) {
    try {
        storage?.removeItem(PRELOAD_RELOAD_KEY);
    } catch {
        return false;
    }
    return true;
}

// Names everything after the path except a list page, which another list does not have.
function addressRest({ search = '', hash = '' }) {
    const kept = search.replace(/^\?/, '').split('&')
        .filter((pair) => pair !== '' && !LIST_PAGE_PARAMS.has(pair.split('=')[0]));
    return `${kept.length > 0 ? `?${kept.join('&')}` : ''}${hash}`;
}

function currentRoute(location, config, storage) {
    const routePath = location.pathname.length > 1
        ? location.pathname.replace(/\/$/, '')
        : location.pathname;
    const [network, path, extra] = routePath.split('/').slice(1);
    const networkList = extra === undefined && btcCoin(network) !== null
        ? listConfig(path)
        : null;
    if (networkList?.multiChain === true) {
        return { kind: 'page', page: 'list', network, path };
    }
    const coinNetwork = extra === undefined && ALL_CHAIN_PAGES.has(path) ? networkOf(network) : null;
    if (coinNetwork !== null) {
        return { kind: 'redirect', to: `/${coinNetwork}/${path}${addressRest(location)}` };
    }

    return resolveLocation(location, {
        coinNetwork: networkOf,
        defaultNetwork: config.defaultNetwork,
        legacyBase: config.legacyBase,
        origin: location.origin,
        rememberedNetwork: storedNetwork(storage),
    });
}

export function initialRoute(location, config, storage) {
    const route = currentRoute(location, config, storage);
    return route.kind === 'redirect'
        ? currentRoute(new URL(route.to, location.href), config, storage)
        : route;
}

export function preloadInitialRoute(
    location,
    config,
    storage,
    preloaders = DEFAULT_PRELOADERS,
) {
    if (!location) return null;
    const route = initialRoute(
        location,
        config ?? { defaultNetwork: null, legacyBase: null },
        storage,
    );
    if (route.kind !== 'page') return null;
    return preloaders[route.page]?.(route) ?? null;
}

// Server-served paths the link interceptor must leave to the browser. They come
// from endpoints.json, the one file web/src may name API paths in.
const RELAY_PATH = endpoints.exceptions.relay;
const ICON_PREFIX = endpoints.exceptions.iconDefault.replace(/[^/]+$/, '');

function isBrowserPath(url) {
    return url.pathname === RELAY_PATH
        || url.pathname.startsWith(ICON_PREFIX)
        || /^\/[^/]+\/api(?:\/|$)/.test(url.pathname);
}

function shouldNavigate(event, anchor, browser, config, storage) {
    if (
        event.defaultPrevented
        || event.button !== 0
        || event.metaKey
        || event.ctrlKey
        || event.shiftKey
        || event.altKey
        || anchor.hasAttribute('download')
    ) return false;

    const targetName = anchor.getAttribute('target');
    if (targetName && targetName.toLowerCase() !== '_self') return false;

    const href = anchor.getAttribute('href');
    if (!href || href.startsWith('#')) return false;

    const url = new URL(href, browser.location.href);
    if (url.origin !== browser.location.origin || isBrowserPath(url)) return false;
    if (
        url.hash
        && url.pathname === browser.location.pathname
        && url.search === browser.location.search
    ) return false;

    return ['page', 'redirect'].includes(currentRoute(url, config, storage).kind);
}

function usePopstate(browser, scrollTarget, setPreloadError, setRevision, shownPath) {
    useEffect(() => {
        const update = () => {
            // Back or Forward between a page's own list pages or tabs is the page's
            // to follow (see urlState.js); remounting it would re-read everything.
            const path = browser.location.pathname;
            if (path === shownPath.current && urlStateOwned(path)) return;
            scrollTarget.current = browser.location.hash || null;
            startTransition(() => {
                setPreloadError(null);
                setRevision((value) => value + 1);
            });
        };
        // A settings change re-renders the page, as the Back that closes the
        // Settings overlay did before pages kept their own URL state.
        const refresh = (event) => {
            if (event.detail?.key === 'network') return;
            scrollTarget.current = browser.location.hash || null;
            startTransition(() => setRevision((value) => value + 1));
        };
        browser.addEventListener('popstate', update);
        browser.addEventListener(PREFERENCES_EVENT, refresh);
        return () => {
            browser.removeEventListener('popstate', update);
            browser.removeEventListener(PREFERENCES_EVENT, refresh);
        };
    }, [browser, scrollTarget, setPreloadError, setRevision, shownPath]);
}

function usePreloadRecovery(browser, setPreloadError) {
    useEffect(() => {
        const recover = (event) => {
            event.preventDefault();
            const targetUrl = browser.location.href;
            const reloadedUrl = storedPreloadUrl(browser.sessionStorage);
            if (reloadedUrl !== targetUrl) {
                rememberPreloadUrl(browser.sessionStorage, targetUrl);
                browser.location.reload();
                return;
            }
            setPreloadError(event.payload || new Error('Could not load the updated page.'));
        };
        browser.addEventListener('vite:preloadError', recover);
        return () => browser.removeEventListener('vite:preloadError', recover);
    }, [browser, setPreloadError]);
}

function useLinkNavigation(browser, config, storage, scrollTarget, setError, setRevision) {
    useEffect(() => {
        const navigate = (event) => {
            const anchor = event.target?.closest?.('a[href]');
            if (!anchor || !shouldNavigate(event, anchor, browser, config, storage)) return;

            event.preventDefault();
            const url = new URL(anchor.getAttribute('href'), browser.location.href);
            browser.history.pushState(null, '', url.href);
            scrollTarget.current = url.hash;
            startTransition(() => {
                setError(null);
                setRevision((value) => value + 1);
            });
        };
        browser.document.addEventListener('click', navigate);
        return () => browser.document.removeEventListener('click', navigate);
    }, [browser, config, scrollTarget, setError, setRevision, storage]);
}

function useRouteEffect(browser, replaceLocation, route) {
    useEffect(() => {
        if (route.kind === 'redirect') {
            browser.history.replaceState(null, '', route.to);
        } else if (route.kind === 'legacy') {
            replaceLocation(route.href);
        }
    }, [browser.history, replaceLocation, route.href, route.kind, route.to]);
}

export function Router({
    config,
    client,
    routes = DEFAULT_ROUTES,
    pageProps = {},
    layout = (page) => page,
    browser = window,
    storage = window.localStorage,
    replaceLocation = (href) => browser.location.replace(href),
}) {
    const [revision, setRevision] = useState(0);
    const [preloadError, setPreloadError] = useState(null);
    const scrollTarget = useRef(browser.location.hash || null);
    const shownPath = useRef(browser.location.pathname);
    shownPath.current = browser.location.pathname;
    const route = currentRoute(browser.location, config, storage);
    const shownRoute = initialRoute(browser.location, config, storage);

    usePopstate(browser, scrollTarget, setPreloadError, setRevision, shownPath);
    usePreloadRecovery(browser, setPreloadError);
    useLinkNavigation(
        browser,
        config,
        storage,
        scrollTarget,
        setPreloadError,
        setRevision,
    );

    useRouteEffect(browser, replaceLocation, route);

    if (shownRoute.kind === 'notfound') return layout(<NotFound />, shownRoute);
    if (shownRoute.kind !== 'page') return null;

    const Page = routes[shownRoute.page];
    const page = Page ? (
        <Page
            {...pageProps}
            config={config}
            client={client}
            legacyBase={config.legacyBase}
            storage={storage}
            {...shownRoute}
            key={`${shownRoute.page}:${revision}`}
        />
    ) : <NotFound />;
    return layout(
        preloadError ? <PageState error={preloadError} /> : (
            <RouteErrorBoundary resetKey={browser.location.href}>
                <Suspense fallback={<LoadingState />}>
                    <RouteReady
                        browser={browser}
                        revision={revision}
                        scrollTarget={scrollTarget}
                    >
                        {page}
                    </RouteReady>
                </Suspense>
            </RouteErrorBoundary>
        ),
        shownRoute,
    );
}
