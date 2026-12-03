// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ListPage } from '../../../src/templates/ListPage.jsx';
import { configs } from '../../../src/templates/lists/smartContracts.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

const timestamp = '1767225600';

const rows = Object.freeze({
    contracts: {
        block_index: '101',
        timestamp,
        source: 'tb1qabcdefghijklmnopqrstuvwx12345678',
        meta_name: 'Escrow',
        code_hash: '0123456789abcdef',
        api_version: '1',
        cooldown_blocks: '12',
    },
    deploy_chunks: {
        block_index: '102',
        timestamp,
        source: 'tb1qdeployer',
        code_hash: 'abcdef0123456789',
        chunk_index: '1',
        total_chunks: '3',
    },
    executions: {
        block_index: '103',
        timestamp,
        contract_index: '42',
        caller: 'tb1qcaller',
        method_name: 'transfer',
        gas_used: '21000',
    },
    deposits: {
        block_index: '104',
        timestamp,
        source: 'tb1qsource',
        contract_index: '42',
        tick: 'XCHAIN',
        amount: '25.5',
    },
    withdrawals: {
        block_index: '105',
        timestamp,
        source: 'tb1qsource',
        contract_index: '42',
        tick: 'XCHAIN',
        amount: '10',
    },
});

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('smart contract lists', () => {
    it('exports one config for every Smart Contracts menu path', () => {
        expect(configs.map(({ path, endpoint, columns }) => ({
            path,
            endpoint,
            fields: columns.map(({ key }) => key),
        }))).toEqual([
            {
                path: 'contracts',
                endpoint: 'contracts',
                fields: [
                    'block_index',
                    'timestamp',
                    'source',
                    'meta_name',
                    'code_hash',
                    'api_version',
                    'cooldown_blocks',
                ],
            },
            {
                path: 'deploy_chunks',
                endpoint: 'deployChunks',
                fields: [
                    'block_index',
                    'timestamp',
                    'source',
                    'code_hash',
                    'chunk_index',
                    'total_chunks',
                ],
            },
            {
                path: 'executions',
                endpoint: 'executions',
                fields: [
                    'block_index',
                    'timestamp',
                    'contract_index',
                    'caller',
                    'method_name',
                    'gas_used',
                ],
            },
            {
                path: 'deposits',
                endpoint: 'deposits',
                fields: [
                    'block_index',
                    'timestamp',
                    'source',
                    'contract_index',
                    'tick',
                    'amount',
                ],
            },
            {
                path: 'withdrawals',
                endpoint: 'withdrawals',
                fields: [
                    'block_index',
                    'timestamp',
                    'source',
                    'contract_index',
                    'tick',
                    'amount',
                ],
            },
        ]);
    });

    it.each(configs)('renders the $path schema fixture through ListPage', async (page) => {
        const fixture = schemaFixture(page.endpoint, {
            total: 1,
            data: [rows[page.path]],
        });
        const client = { read: vi.fn().mockResolvedValue(fixture) };

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path={page.path}
                client={client}
                pageConfig={page}
            />,
        );

        expect(screen.getByRole('heading', { name: page.title })).toBeTruthy();
        const table = await screen.findByRole('table');
        const labels = page.columns.map(({ label }) => label);
        if (page.path === 'contracts' || page.path === 'executions') labels.push('View');
        expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent))
            .toEqual(labels);
        expect(within(table).getAllByRole('row')).toHaveLength(2);
        if (page.path === 'contracts') {
            const source = within(table).getByRole('link', { name: rows.contracts.source });
            expect(source.getAttribute('href')).toBe(`/TBTC/address/${rows.contracts.source}`);
            expect(source.getAttribute('title')).toBe(rows.contracts.source);
        }
        expect(client.read).toHaveBeenCalledWith(
            page.endpoint,
            { COIN: 'TBTC' },
            { query: { limit: 25 } },
        );
    });
});
