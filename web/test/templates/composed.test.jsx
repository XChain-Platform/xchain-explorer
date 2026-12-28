// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    ComposedPage,
    composedConfig,
    configs,
} from '../../src/templates/composed.js';
import endpoints from '../../src/api/endpoints.json';
import { resolveLocation } from '../../src/shell/legacy.js';
import { Router } from '../../src/shell/Router.jsx';
import openapiLock from '../../openapi.lock.json';
import { schemaFixture } from '../helpers/schemaFixture.js';

afterEach(cleanup);

function mempoolFixture() {
    const path = '/{COIN}/api/mempool';
    endpoints.mempool = path;
    openapiLock.templates.mempool = path;
    try {
        return schemaFixture('mempool');
    } finally {
        delete endpoints.mempool;
        delete openapiLock.templates.mempool;
    }
}

function responseFor(endpoint) {
    return endpoint === 'mempool' ? mempoolFixture() : schemaFixture(endpoint);
}

function renderPage(pageConfig) {
    const client = {
        read: vi.fn((endpoint) => Promise.resolve(responseFor(endpoint))),
    };
    render(
        <ComposedPage
            client={client}
            coin="TBTC"
            network="testnet"
            path={pageConfig.path}
            pageConfig={pageConfig}
        />,
    );
    return client;
}

describe('composed page configs', () => {
    it('registers governance and mempool', () => {
        expect(configs.map(({ path, sources }) => ({
            path,
            sources: sources.map(({ key }) => key),
        }))).toEqual([
            { path: 'governance', sources: ['polls', 'governance_proposals'] },
            { path: 'mempool', sources: ['mempool'] },
        ]);
        expect(composedConfig('missing')).toBeNull();
    });

    it.each(configs)('renders $path against schema fixtures', async (pageConfig) => {
        const client = renderPage(pageConfig);

        expect(screen.getByRole('heading', { name: pageConfig.title, level: 1 })).toBeTruthy();
        const tables = await screen.findAllByRole('table');
        expect(tables).toHaveLength(pageConfig.sources.length);

        pageConfig.sources.forEach((source, index) => {
            expect(within(tables[index]).getAllByRole('columnheader').map((cell) => cell.textContent))
                .toEqual(source.columns.map(({ label }) => label));
            const expectedRows = pageConfig.path === 'mempool' ? 3 : 2;
            expect(within(tables[index]).getAllByRole('row')).toHaveLength(expectedRows);
            expect(client.read).toHaveBeenCalledWith(
                source.endpoint,
                { COIN: 'TBTC' },
                { query: {
                    limit: source.endpoint === 'mempool' ? 10 : 25,
                    ...(source.endpoint === 'mempool' ? { view: 'summary' } : {}),
                } },
            );
        });
    });

    it.each(['governance', 'mempool'])('routes /{COIN}/%s through the composed page', (path) => {
        expect(resolveLocation(
            { pathname: `/TBTC/${path}`, search: '' },
            {
                coinNetwork: (coin) => (coin === 'TBTC' ? 'testnet' : null),
                defaultNetwork: 'testnet',
                legacyBase: 'https://legacy.example',
                origin: 'https://current.example',
            },
        )).toEqual({
            kind: 'page',
            page: 'composed',
            coin: 'TBTC',
            network: 'testnet',
            path,
        });
    });

    it.each(configs)('registers $path with the Router default routes', async (pageConfig) => {
        const client = {
            read: vi.fn((endpoint) => Promise.resolve(responseFor(endpoint))),
        };
        window.history.replaceState(null, '', `/TBTC/${pageConfig.path}`);

        render(
            <Router
                config={{
                    defaultNetwork: 'testnet',
                    legacyBase: 'https://legacy.example',
                }}
                client={client}
            />,
        );

        expect(await screen.findByRole('heading', {
            name: pageConfig.title,
            level: 1,
        })).toBeTruthy();
    });
});
