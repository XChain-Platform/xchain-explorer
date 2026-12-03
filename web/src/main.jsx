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
import { App } from './App.jsx';
import { loadConfig } from './appConfig.js';
import { NETWORKS } from './api/networks.js';
import { loadTheme } from './theme/loadTheme.js';

async function boot() {
    const fetch = globalThis.fetch.bind(globalThis);
    const { config, error } = await loadConfig(fetch, NETWORKS);
    if (error) console.warn(`Explorer configuration: ${error}`);
    await loadTheme(config, { fetch });

    createRoot(document.getElementById('root')).render(
        <StrictMode>
            <App config={config} />
        </StrictMode>,
    );
}

void boot();
