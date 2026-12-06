// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useEffect, useState } from 'react';
import { btcCoin, networkOf } from '../api/networks.js';
import { ActionPage } from '../pages/action/ActionPage.jsx';
import { AddressPage } from '../pages/address/AddressPage.jsx';
import { AboutPage } from '../pages/about/AboutPage.jsx';
import { ApiPage } from '../pages/api/ApiPage.jsx';
import { HomePage } from '../pages/home/HomePage.jsx';
import { ShopPage } from '../pages/shop/ShopPage.jsx';
import { TokenPage } from '../pages/token/TokenPage.jsx';
import { TransactionPage } from '../pages/tx/TransactionPage.jsx';
import { StyleGuidePage } from '../style-guide/StyleGuidePage.jsx';
import { ComposedPage } from '../templates/composed.js';
import { DetailPage } from '../templates/DetailPage.jsx';
import { ListPage } from '../templates/ListPage.jsx';
import { StaticPage } from '../templates/StaticPage.jsx';
import { listConfig } from '../templates/listRegistry.js';
import { resolveLocation } from './legacy.js';
import { NotFound } from './NotFound.jsx';
import { SearchResults } from './SearchResults.jsx';

export const NETWORK_STORAGE_KEY = 'xchain-explorer-network';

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

function storedNetwork(storage) {
    try {
        return storage?.getItem(NETWORK_STORAGE_KEY);
    } catch {
        return null;
    }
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

    return resolveLocation(location, {
        coinNetwork: networkOf,
        defaultNetwork: config.defaultNetwork,
        legacyBase: config.legacyBase,
        origin: location.origin,
        rememberedNetwork: storedNetwork(storage),
    });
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
    const route = currentRoute(browser.location, config, storage);

    useEffect(() => {
        const update = () => setRevision((value) => value + 1);
        browser.addEventListener('popstate', update);
        return () => browser.removeEventListener('popstate', update);
    }, [browser]);

    useEffect(() => {
        if (route.kind === 'redirect') {
            browser.history.replaceState(null, '', route.to);
            setRevision((value) => value + 1);
        } else if (route.kind === 'legacy') {
            replaceLocation(route.href);
        }
    }, [browser.history, replaceLocation, route.href, route.kind, route.to]);

    if (route.kind === 'notfound') return layout(<NotFound />, route);
    if (route.kind !== 'page') return null;

    const Page = routes[route.page];
    const page = Page ? (
        <Page
            {...pageProps}
            config={config}
            client={client}
            legacyBase={config.legacyBase}
            storage={storage}
            {...route}
            key={`${route.page}:${revision}`}
        />
    ) : <NotFound />;
    return layout(page, route);
}
