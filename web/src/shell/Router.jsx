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
import { networkOf } from '../api/networks.js';
import { resolveLocation } from './legacy.js';
import { NotFound } from './NotFound.jsx';

export const NETWORK_STORAGE_KEY = 'xchain-explorer-network';

function storedNetwork(storage) {
    try {
        return storage?.getItem(NETWORK_STORAGE_KEY);
    } catch {
        return null;
    }
}

function currentRoute(location, config, storage) {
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
    routes = {},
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

    if (route.kind === 'notfound') return <NotFound />;
    if (route.kind !== 'page') return null;

    const Page = routes[route.page];
    return Page ? <Page {...route} key={`${route.page}:${revision}`} /> : <NotFound />;
}
