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
import { cleanup, render, screen, within } from '@testing-library/react';
import {
    afterEach, beforeEach, describe, expect, it, vi,
} from 'vitest';

import { App } from '../../../src/App.jsx';
import { createApiClient } from '../../../src/api/client.js';
import {
    Body,
    contractsLanding,
    listSub,
} from '../../../src/pages/contracts/contractsLanding.jsx';
import { loadContractStats } from '../../../src/pages/contracts/loadContractStats.js';
import { ListPage } from '../../../src/templates/ListPage.jsx';
import { listConfig } from '../../../src/templates/listRegistry.js';
import { contractStatsBody } from '../../fixtures/contractStats.js';
import { createFetchCounter } from '../../helpers/fetchCounter.js';

const COINS = ['TBTC', 'TDOGE', 'TLTC'];
const CONFIG = Object.freeze({ defaultNetwork: 'testnet', theme: {} });
const stylesheet = readFileSync(
    'web/src/pages/contracts/contractsLanding.module.css',
    'utf8',
);

function contractRows(count, coin) {
    return Array.from({ length: count }, (_, index) => ({
        block_index: String(10_000 - index),
        timestamp: 1_764_900_000 - index,
        source: `${coin.toLowerCase()}-source-${index}`,
        meta_name: `Contract ${index + 1}`,
        code_hash: `${coin.toLowerCase()}-hash-${index}`,
        api_version: '1',
        cooldown_blocks: String(index),
    }));
}

function nullableStatsBody(coin) {
    return {
        ...contractStatsBody(coin),
        counting: [
            'contracts_total', 'valid_total', 'by_status', 'deployers', 'code_hashes',
            'deploys', 'features', 'newest', 'most_used', 'recent_calls', 'templates',
        ],
        contracts_total: null,
        valid_total: null,
        by_status: null,
        deployers: null,
        code_hashes: null,
        deploys: null,
        features: null,
        newest: null,
        most_used: null,
        recent_calls: null,
        templates: null,
    };
}

function pageHarness({
    listRows = 10,
    statsRows = 5,
    failedStats = [],
    nullStats = false,
} = {}) {
    const counter = createFetchCounter((url) => {
        const stats = url.match(/^\/(TBTC|TDOGE|TLTC)\/api\/stats\/contracts$/);
        if (stats) {
            if (failedStats.includes(stats[1])) return { status: 503, body: {} };
            return {
                body: nullStats
                    ? nullableStatsBody(stats[1])
                    : contractStatsBody(stats[1], { rows: statsRows }),
            };
        }

        const list = url.match(/^\/(TBTC|TDOGE|TLTC)\/api\/contracts\?limit=10$/);
        if (list) {
            return {
                body: { data: contractRows(listRows, list[1]), total: listRows },
            };
        }
        throw new Error(`Missing contract fixture for ${url}`);
    });
    const api = createApiClient({ fetch: counter.fetch, sleep: async () => {} });
    const client = {
        ...api,
        read(name, params, options) {
            if (name !== 'contractStats') return api.read(name, params, options);
            const url = `/${params.COIN}/api/stats/contracts`;
            return counter.fetch(url).then(async (response) => {
                if (!response.ok) throw new Error(`Stats unavailable for ${params.COIN}`);
                return response.json();
            });
        },
    };
    return { client, counter };
}

async function renderApp(path, options) {
    window.history.replaceState(null, '', path);
    const harness = pageHarness(options);
    render(<App config={CONFIG} client={harness.client} />);
    await screen.findByRole('table');
    return harness;
}

function expectInOrder(labels) {
    const elements = labels.map((label) => screen.getAllByText(label, { exact: true })[0]);
    elements.slice(1).forEach((element, index) => {
        expect(elements[index].compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING)
            .not.toBe(0);
    });
}

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('contracts landing page', () => {
    it.each([
        ['/testnet/contracts', '41 contracts, newest first, every chain'],
        ['/TDOGE/contracts', '20 contracts, newest first'],
    ])('renders %s in the selected layout order', async (path, subline) => {
        await renderApp(path);

        expectInOrder([
            'Contracts deployed',
            'Valid deployments',
            'Builders',
            'Deployed recently',
            'Newly deployed',
            'Most used',
            'Popular templates',
            'Notable features',
            'All contracts',
        ]);
        expect(screen.getByText(subline)).toBeTruthy();
        const table = screen.getByRole('table');
        expect(within(table).getAllByRole('columnheader').map((header) => header.textContent))
            .toEqual(expect.arrayContaining([
                'Block', 'Time', 'Source', 'Name', 'Code Hash', 'API', 'Staking',
            ]));
        expect(screen.queryByText(/needs new endpoint/i)).toBeNull();
        expect(screen.queryByText(/data sources/i)).toBeNull();
    });

    it('shows chain and network figures with the matching newest-first wording', async () => {
        await renderApp('/TDOGE/contracts');
        expect(screen.getByText('41 across testnet')).toBeTruthy();
        expect(screen.getByText(/newest first$/i)).toBeTruthy();

        cleanup();
        await renderApp('/testnet/contracts');
        const band = screen.getByRole('region', { name: 'Contract statistics' });
        expect(within(band).getByText('41', { exact: true })).toBeTruthy();
        expect(screen.getByText(/newest first, every chain$/i)).toBeTruthy();
    });

    it('keeps partial figures and names a failed chain', async () => {
        await renderApp('/testnet/contracts', { failedStats: ['TLTC'] });

        expect(screen.getByText('Figures missing for Litecoin.')).toBeTruthy();
        expect(screen.getByText('Newest first, every chain', { exact: true })).toBeTruthy();
        expect(screen.getByText('Newly deployed')).toBeTruthy();
    });

    it('keeps the table when every stats read fails', async () => {
        await renderApp('/testnet/contracts', { failedStats: COINS });

        expect(screen.getByText('Contract figures are not available right now.')).toBeTruthy();
        expect(screen.getByRole('table')).toBeTruthy();
        expect(screen.queryByText('Contracts deployed')).toBeNull();
    });

    it('passes null sections through the loader and marks every section still counting', async () => {
        const bodies = new Map(COINS.map((coin) => [coin, nullableStatsBody(coin)]));
        const data = await loadContractStats({
            network: 'testnet',
            readStats: (coin) => bodies.get(coin),
        });

        expect(data.view).toMatchObject({
            contracts_total: null,
            valid_total: null,
            by_status: null,
            deployers: null,
            code_hashes: null,
            deploys: null,
            features: null,
            newest: null,
            most_used: null,
            recent_calls: null,
            templates: null,
            counting: nullableStatsBody('TBTC').counting,
        });

        render(<Body data={data} error={null} />);
        expect(screen.getAllByText('Still counting')).toHaveLength(8);
        expectInOrder([
            'Contracts deployed', 'Valid deployments', 'Builders', 'Deployed recently',
            'Newly deployed', 'Most used', 'Popular templates', 'Notable features',
        ]);
    });

    it('turns a rejected landing load into the unavailable line without a loading state', async () => {
        const config = {
            ...listConfig('contracts'),
            landing: {
                ...contractsLanding,
                load: vi.fn().mockRejectedValue(new Error('unavailable')),
            },
        };
        const client = { read: vi.fn().mockResolvedValue({ data: contractRows(1, 'TDOGE'), total: 1 }) };

        render(
            <ListPage
                coin="TDOGE"
                network="testnet"
                path="contracts"
                client={client}
                pageConfig={config}
            />,
        );

        expect(await screen.findByText('Contract figures are not available right now.')).toBeTruthy();
        expect(screen.queryByLabelText('Loading page')).toBeNull();
        expect(screen.getByRole('table')).toBeTruthy();
    });

    it('uses uncounted list subtitles while loading, after failures, and for null counts', () => {
        expect(listSub({ coin: null, coins: COINS, data: null }))
            .toBe('Newest first, every chain');
        expect(listSub({
            coin: null,
            coins: COINS,
            data: { failed: ['TLTC'], network_total: 38, counts: {} },
        })).toBe('Newest first, every chain');
        expect(listSub({
            coin: 'TDOGE',
            coins: ['TDOGE'],
            data: { failed: [], network_total: 21, counts: { TDOGE: null } },
        })).toBe('Newest first');
    });

    it('uses only shared tokens and the required responsive ranked grid', () => {
        expect(stylesheet).toContain('grid-template-columns: repeat(3, minmax(0, 1fr));');
        expect(stylesheet).toContain('gap: var(--xc-space-4);');
        expect(stylesheet).toContain('@media (max-width: 900px)');
        expect(stylesheet).toContain('grid-template-columns: minmax(0, 1fr);');
        expect(stylesheet).not.toMatch(/#[\da-f]{3,8}|rgba?\(|hsla?\(/i);
    });
});

describe('contracts landing request budget', () => {
    async function baselineCount(path, listRows) {
        cleanup();
        const { client, counter } = pageHarness({ listRows });
        const chain = path.startsWith('/TDOGE');
        render(
            <ListPage
                coin={chain ? 'TDOGE' : undefined}
                network="testnet"
                path="contracts"
                client={client}
                pageConfig={{ ...listConfig('contracts'), landing: undefined }}
            />,
        );
        await screen.findByRole('table');
        return counter.count();
    }

    it.each(['/testnet/contracts', '/TDOGE/contracts'])(
        'adds exactly three bounded stats reads at %s',
        async (path) => {
            const totals = [];
            for (const listRows of [10, 50]) {
                for (const statsRows of [3, 5]) {
                    const baseline = await baselineCount(path, listRows);
                    cleanup();
                    const { counter } = await renderApp(path, { listRows, statsRows });
                    const statsUrls = counter.urls().filter((url) => (
                        url.endsWith('/api/stats/contracts')
                    ));

                    expect(statsUrls).toHaveLength(3);
                    expect(new Set(statsUrls)).toEqual(new Set(COINS.map(
                        (coin) => `/${coin}/api/stats/contracts`,
                    )));
                    expect(counter.count()).toBe(baseline + 3);
                    expect(counter.repeats()).toEqual([]);
                    totals.push(counter.count());
                }
            }
            expect(new Set(totals)).toHaveLength(1);
        },
    );
});
