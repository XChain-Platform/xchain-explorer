// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/App.jsx';
import { createApiClient } from '../src/api/client.js';
import { createFetchCounter } from './helpers/fetchCounter.js';

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/testnet');
const manifest = JSON.parse(readFileSync(join(fixtureDir, 'manifest.json'), 'utf8'));
const fixtures = new Map(manifest.files.map((entry) => [
    entry.url,
    JSON.parse(readFileSync(join(fixtureDir, entry.file), 'utf8')),
]));
const config = {
    defaultNetwork: 'testnet',
    legacyBase: 'https://legacy.example',
    theme: {},
};
const address = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';
const transaction = '988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb099a9';

function fixtureClient() {
    const counter = createFetchCounter((url) => {
        const summaryTransaction = url.endsWith('?include=primary_action&view=summary');
        const fixture = fixtures.get(url)
            || fixtures.get(url.replace(/\?include=primary_action&view=summary$/, ''))
            || fixtures.get(url.replace(/\?include=primary_action$/, ''));
        if (!fixture && url.includes('/api/token/XCHAIN')) {
            return { status: 200, body: { info: {}, supply: {} } };
        }
        if (!fixture && url.includes('/api/holders/XCHAIN?limit=1')) {
            return { status: 200, body: { data: [], total: 0 } };
        }
        if (!fixture && url.includes('/api/markets/XCHAIN')) {
            return { status: 200, body: { data: [], total: 0 } };
        }
        if (!fixture && url.includes('/api/pending/')) {
            return { status: 200, body: { data: [], total: 0, totals: [] } };
        }
        if (!fixture && url.includes('/TLTC/api/contract/')) {
            return { status: 200, body: { block_index: '0' } };
        }
        if (!fixture && url.includes('/TLTC/api/action/34')) {
            return { status: 200, body: { block_index: '0', source: '' } };
        }
        if (!fixture) throw new Error(`Missing fixture for ${url}`);
        const body = summaryTransaction
            ? {
                ...fixture.body,
                primary_action: fixtures.get('/TBTC/api/action/566').body,
            }
            : fixture.body;
        return { status: fixture.status, body };
    });
    return createApiClient({ fetch: counter.fetch, sleep: async () => {} });
}

async function readMetadata({ url, coin, tick }) {
    const query = new URLSearchParams({ url, coin, tick });
    const fixture = fixtures.get(`/relay?${query}`);
    if (!fixture) throw new Error(`Missing metadata fixture for ${url}`);
    return { status: fixture.status, text: JSON.stringify(fixture.body) };
}

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('App routes', () => {
    it.each([
        ['/testnet', 'XChain Testnet Explorer'],
        ['/testnet/search/XCHAIN', 'Results for “XCHAIN”'],
        [
            '/TDOGE/token/VELVETDUCK',
            "OoakosiMo's Imaginary Secretary: Velvet Duck",
        ],
        [`/TBTC/address/${address}`, address],
        [`/TBTC/tx/${transaction}`, /^Transaction/],
    ])('renders the shell and page title at %s', async (path, title) => {
        window.history.replaceState(null, '', path);
        render(
            <App
                config={config}
                client={fixtureClient()}
                pageProps={{ readMetadata }}
            />,
        );

        expect(await screen.findByRole('heading', { level: 1, name: title })).toBeTruthy();
        const header = screen.getByRole('navigation', {
            name: 'Primary navigation',
        }).closest('header');
        expect(within(header).getByRole('img', { name: 'XChain Explorer' })).toBeTruthy();
        const footer = screen.getByRole('contentinfo');
        expect(within(footer).getByText('© 2025–2026 Dankest, LLC.')).toBeTruthy();
        const trademarkLink = within(footer).getByRole('link', {
            name: 'XChain is a trademark of Dankest, LLC',
        });
        expect(trademarkLink.getAttribute('href')).toBe('https://dankest.llc');
    });
});
