// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ListPage } from '../../../src/templates/ListPage.jsx';
import { configs } from '../../../src/templates/lists/staking.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('staking list configs', () => {
    it('covers every Staking data-menu path with its API endpoint', () => {
        expect(configs.map(({ path, endpoint, title }) => ({ path, endpoint, title }))).toEqual([
            { path: 'stakes', endpoint: 'stakes', title: 'Stakes' },
            { path: 'unstakes', endpoint: 'unstakes', title: 'Unstakes' },
            { path: 'delegations', endpoint: 'delegations', title: 'Delegations' },
            {
                path: 'contract_delegations',
                endpoint: 'contractDelegations',
                title: 'Contract Delegations',
            },
            {
                path: 'delegation_revocations',
                endpoint: 'delegationRevocations',
                title: 'Delegation Revocations',
            },
            { path: 'collects', endpoint: 'collects', title: 'Reward Claims' },
            {
                path: 'contract_stakes',
                endpoint: 'contractStakes',
                title: 'Contract Stakes',
            },
            {
                path: 'contract_unstakes',
                endpoint: 'contractUnstakes',
                title: 'Contract Unstakes',
            },
        ]);
    });

    it('preserves the legacy XChain field columns in display order', () => {
        expect(Object.fromEntries(configs.map(({ path, columns }) => [
            path,
            columns.map(({ label }) => label),
        ]))).toEqual({
            stakes: ['Block', 'Time', 'Source', 'Signing Pubkey', 'Version', 'Amount'],
            unstakes: [
                'Block',
                'Time',
                'Source',
                'Signing Pubkey',
                'Amount',
                'Cooldown End',
            ],
            delegations: ['Block', 'Time', 'Source', 'Signing Pubkey'],
            contract_delegations: [
                'Block',
                'Time',
                'Source',
                'Signing Pubkey',
                'Contract',
                'Tick',
                'Activation',
                'Deactivation',
            ],
            delegation_revocations: [
                'Block',
                'Time',
                'Source',
                'Revoked Pubkey',
                'Deactivation Block',
            ],
            collects: ['Block', 'Time', 'Source', 'Amount'],
            contract_stakes: [
                'Block',
                'Time',
                'Source',
                'Signing Pubkey',
                'Contract',
                'Token',
                'Amount',
            ],
            contract_unstakes: [
                'Block',
                'Time',
                'Source',
                'Signing Pubkey',
                'Contract',
                'Token',
                'Amount',
                'Cooldown End',
            ],
        });
    });

    it.each(configs)('renders $path through ListPage from its schema fixture', async (config) => {
        const fixture = schemaFixture(config.endpoint);
        const client = { read: vi.fn().mockResolvedValue(fixture) };

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path={config.path}
                client={client}
                pageConfig={config}
            />,
        );

        expect(screen.getByRole('heading', { name: config.title })).toBeTruthy();
        expect(await screen.findByRole('table')).toBeTruthy();
        expect(client.read).toHaveBeenCalledWith(
            config.endpoint,
            { COIN: 'TBTC' },
            { query: { limit: 10 } },
        );
        expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(
            config.columns.map(({ label }) => label),
        );
    });
});
