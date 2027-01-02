// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@xchain-wallet/core/ui/tokens.css';
import './explorerType.css';
import './links.css';
import { App } from './App.jsx';
import { loadConfig } from './appConfig.js';
import { startTokenIcons } from './actions/tokenIcons.js';
import { createApiClient } from './api/client.js';
import { NETWORKS } from './api/networks.js';
import { startInitialRouteData } from './shell/bootData.js';
import { initialRoute, preloadInitialRoute } from './shell/Router.jsx';
import { loadTheme, startThemeRequests } from './theme/loadTheme.js';

export async function boot(options = {}) {
    const fetch = options.fetch ?? globalThis.fetch.bind(globalThis);
    const themeOptions = { ...options.themeOptions, fetch };
    const configRequest = loadConfig(fetch, NETWORKS);
    const themeRequests = startThemeRequests(themeOptions);
    const preloadRoute = options.preloadRoute ?? preloadInitialRoute;
    const location = options.location ?? globalThis.location;
    const storage = options.storage ?? globalThis.localStorage;
    let pageRequest = preloadRoute(location, null, storage);
    let pageReady = pageRequest?.catch(() => undefined);
    const warn = options.warn ?? globalThis.console.warn.bind(globalThis.console);
    const { config, error } = await configRequest;
    if (error) warn(`Explorer configuration: ${error}`);
    const client = options.client ?? createApiClient({ fetch });
    startTokenIcons(client);
    const route = location ? initialRoute(location, config, storage) : null;
    const startRouteData = options.startRouteData ?? startInitialRouteData;
    try {
        Promise.resolve(startRouteData(client, route, storage)).catch(() => {});
    } catch {}
    if (!pageRequest) {
        pageRequest = preloadRoute(location, config, storage);
        pageReady = pageRequest?.catch(() => undefined);
    }
    await Promise.all([
        loadTheme(config, { ...themeOptions, requests: themeRequests }),
        pageReady,
    ]);

    const root = options.root ?? globalThis.document.getElementById('root');
    const create = options.createRoot ?? createRoot;
    create(root).render(
        <StrictMode>
            <App config={config} client={client} />
        </StrictMode>,
    );
}

if (globalThis.document) void boot();
