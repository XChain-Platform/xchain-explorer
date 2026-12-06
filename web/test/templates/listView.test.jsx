// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ListPage } from '../../src/templates/ListPage.jsx';
import { schemaFixture } from '../helpers/schemaFixture.js';

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

function renderList(pageConfig, response) {
    const client = { read: vi.fn().mockResolvedValue(response) };
    render(
        <ListPage
            coin="TBTC"
            network="testnet"
            path={pageConfig.path}
            client={client}
            pageConfig={pageConfig}
        />,
    );
}

describe('list template View column', () => {
    it('renders a View action link for every sends row', async () => {
        const response = schemaFixture('sends');
        const rows = [
            response.data[0],
            {
                ...response.data[0],
                action_index: '2',
                block_index: '2',
                source: 'tb1qsecond',
                tick: 'SECOND',
            },
        ];

        renderList({
            path: 'sends',
            endpoint: 'sends',
            title: 'Sends',
            columns: [
                { label: 'Block', field: 'block_index', format: 'int', link: 'block' },
                { label: 'Token', field: 'tick', link: 'token' },
                { label: 'Source', field: 'source', link: 'address' },
            ],
        }, { ...response, total: rows.length, data: rows });

        const views = await screen.findAllByRole('link', { name: /^View action/ });
        expect(views.map((view) => view.getAttribute('href'))).toEqual([
            `/TBTC/action/${rows[0].action_index}`,
            '/TBTC/action/2',
        ]);
        expect(screen.getByRole('columnheader', { name: 'View' })).toBeTruthy();
        expect(screen.getByRole('link', { name: rows[0].block_index })).toBeTruthy();
        expect(screen.getByRole('link', { name: rows[0].tick })).toBeTruthy();
        expect(screen.getByRole('link', { name: rows[0].source })).toBeTruthy();
    });

    it('does not render a View column for rows without action or transaction identifiers', async () => {
        const response = schemaFixture('markets');

        renderList({
            path: 'markets',
            endpoint: 'markets',
            title: 'Markets',
            columns: [{ label: 'Market', field: 'id' }],
        }, response);

        expect(await screen.findByRole('columnheader', { name: 'Market' })).toBeTruthy();
        expect(screen.queryByRole('columnheader', { name: 'View' })).toBeNull();
        expect(screen.queryByRole('link', { name: /^View/ })).toBeNull();
    });
});
