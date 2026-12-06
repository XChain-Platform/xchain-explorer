// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { DEFAULT_CONFIG } from './appConfig.js';
import { Footer } from './shell/Footer.jsx';
import { Header } from './shell/Header.jsx';
import { Router } from './shell/Router.jsx';
import layoutStyles from './shell/layout.module.css';

function AppLayout({ children, config, route, storage }) {
    const network = route.network ?? config.defaultNetwork;
    return (
        <div className={layoutStyles.shell}>
            <Header
                config={config}
                network={network}
                coin={route.coin}
                page={route.page}
                storage={storage}
            />
            <div className={`${layoutStyles.container} ${layoutStyles.content}`}>
                {children}
            </div>
            <Footer network={network} />
        </div>
    );
}

export function App({
    config = DEFAULT_CONFIG,
    client,
    browser = window,
    storage = window.localStorage,
    routes,
    pageProps,
}) {
    return (
        <Router
            config={config}
            client={client}
            browser={browser}
            storage={storage}
            routes={routes}
            pageProps={pageProps}
            layout={(page, route) => (
                <AppLayout config={config} route={route} storage={storage}>
                    {page}
                </AppLayout>
            )}
        />
    );
}
