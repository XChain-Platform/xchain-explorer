/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../../src/api/client.js';
import { HomePage } from '../../src/pages/home/HomePage.jsx';
import { setPreference } from '../../src/shell/preferences.js';
import { createFetchCounter } from '../helpers/fetchCounter.js';

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/testnet');
const manifest = JSON.parse(readFileSync(join(fixtureDir, 'manifest.json'), 'utf8'));
const fixtures = new Map(manifest.files.map((entry) => [
    entry.url,
    JSON.parse(readFileSync(join(fixtureDir, entry.file), 'utf8')),
]));
const pendingReads = (coin) => [`/${coin}/api/pending?view=summary`];
const homeReads = (coin) => [`/${coin}/api/home?limit=10&view=summary`];

function fixtureBody(url) {
    const direct = fixtures.get(url);
    if (direct) return direct;
    if (url.endsWith('/api/pending?view=summary')) return { status: 200, body: { data: [], total: 0 } };

    const homeMatch = url.match(/^\/(TBTC|TDOGE|TLTC)\/api\/home\?limit=10&view=summary$/);
    if (homeMatch) {
        const coin = homeMatch[1];
        const network = fixtureBody(`/${coin}/api/network`);
        const blocks = fixtureBody(`/${coin}/api/blocks?limit=10`);
        const history = fixtureBody(`/${coin}/api/history?limit=10`);
        const actions = fixtureBody(`/${coin}/api/actions?limit=10`);
        return {
            status: 200,
            body: {
                network: network.body,
                blocks: blocks.body,
                history: history.body,
                actionsTotal: actions.body.total,
            },
        };
    }

    const match = url.match(/^\/(TBTC|TDOGE|TLTC)\/api\/(blocks|history|actions)\?limit=10$/);
    if (!match) return null;
    const [, coin, resource] = match;
    if (resource === 'blocks') return fixtures.get(`/${coin}/api/blocks?limit=8`);
    if (resource === 'actions') return fixtures.get(`/${coin}/api/actions?limit=1`);

    const data = ['sends', 'mints', 'issues'].flatMap((name) => (
        fixtures.get(`/${coin}/api/${name}?limit=8`)?.body?.data ?? []
    )).map((row) => ({ ...row, details: { ...row } }));
    return { status: 200, body: { data } };
}

function fixtureClient() {
    const counter = createFetchCounter((url) => {
        const fixture = fixtureBody(url);
        if (!fixture) throw new Error(`Missing fixture for ${url}`);
        return { status: fixture.status, body: fixture.body };
    });
    return {
        counter,
        client: createApiClient({ fetch: counter.fetch, sleep: async () => {} }),
    };
}

function listRows(name) {
    return within(screen.getByRole('list', { name })).getAllByRole('listitem');
}

afterEach(() => {
    cleanup();
    localStorage.clear();
});

describe('HomePage chain preference', () => {
    it('loads and shows only Dogecoin when DOGE is stored', async () => {
        localStorage.setItem('xchain-explorer.pref.chain', 'DOGE');
        const { client, counter } = fixtureClient();
        render(<HomePage network="testnet" client={client} legacyBase="https://legacy.example" />);

        expect(await screen.findByText('Showing Dogecoin only.')).toBeTruthy();
        expect(counter.urls()).toEqual([
            ...homeReads('TDOGE'),
            '/TDOGE/api/price_snapshots?limit=100',
            ...pendingReads('TDOGE'),
        ]);

        const stats = screen.getByRole('region', { name: 'Network statistics' });
        await within(stats).findByRole('link', { name: '0 pending actions' });
        expect([...stats.children].slice(1).map((card) => card.textContent)).toEqual([
            'Actions6,887On DOGE0 pending',
            'Tokens58',
            'Latest blocks68,127,136',
            'Fees1,117 koinu/byte',
        ]);

        for (const name of ['Latest Blocks', 'Latest Actions']) {
            const rows = listRows(name);
            expect(rows.length).toBeGreaterThan(0);
            rows.forEach((row) => {
                within(row).getAllByRole('link').forEach((link) => {
                    expect(link.getAttribute('href')).toMatch(/^https:\/\/legacy\.example\/TDOGE\/|^\/TDOGE\//);
                });
            });
        }

        expect(screen.getByRole('link', { name: 'View all blocks' }).getAttribute('href'))
            .toBe('/TDOGE/blocks');
        expect(screen.getByRole('link', { name: 'View all actions' }).getAttribute('href'))
            .toBe('/TDOGE/actions');

        const opened = vi.fn();
        window.addEventListener('xchain-explorer:open-settings', opened);
        fireEvent.click(screen.getByRole('button', { name: 'Change' }));
        window.removeEventListener('xchain-explorer:open-settings', opened);
        expect(opened).toHaveBeenCalledOnce();
    });

    it('loads all three chains and omits the filter line with no stored preference', async () => {
        const { client, counter } = fixtureClient();
        render(<HomePage network="testnet" client={client} legacyBase="https://legacy.example" />);

        expect(await screen.findByRole('heading', {
            level: 1,
            name: 'XChain Testnet Explorer',
        })).toBeTruthy();
        expect(counter.urls()).toEqual([
            ...['TBTC', 'TDOGE', 'TLTC'].flatMap(homeReads),
            '/TBTC/api/token/XCHAIN',
            '/TBTC/api/price_snapshots?limit=100',
            ...['TBTC', 'TDOGE', 'TLTC'].flatMap(pendingReads),
        ]);
        expect(screen.queryByText(/Showing .* only\./)).toBeNull();
        expect(screen.queryByRole('button', { name: 'Change' })).toBeNull();

        counter.reset();
        act(() => {
            expect(setPreference('chain', 'DOGE')).toBe(true);
        });
        expect(await screen.findByText('Showing Dogecoin only.')).toBeTruthy();
        expect(counter.urls()).toEqual([
            ...homeReads('TDOGE'),
            '/TDOGE/api/price_snapshots?limit=100',
            ...pendingReads('TDOGE'),
        ]);
    });
});
