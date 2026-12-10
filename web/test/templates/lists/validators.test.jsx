// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ListPage } from '../../../src/templates/ListPage.jsx';
import { actionCell, timeCell } from '../../../src/lists/cells.jsx';
import { listConfig } from '../../../src/templates/listRegistry.js';
import {
    ValidatorSetProof,
    configs,
} from '../../../src/templates/lists/validators.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

const expected = [
    ['validators', 'validators', 'Validators'],
    ['validator_capabilities', 'validatorCapabilities', 'Validator Capabilities'],
    ['capability_snapshots', 'capabilitySnapshots', 'Capability Snapshots'],
    ['checkpoints', 'checkpoints', 'State Checkpoints'],
    ['reorgs', 'reorgs', 'Reorg History'],
    ['rewards', 'rewards', 'Validator Rewards'],
    ['full_node_verifications', 'fullNodeVerifications', 'Full-Node Verifications'],
    ['slash_events', 'slashEvents', 'Slash Events'],
    ['capability_slash_events', 'capabilitySlashEvents', 'Capability Slashes'],
    ['slash_proposals', 'slashProposals', 'Slash Proposals'],
    ['attest_validator_stats', 'attestValidatorStats', 'Attestation Validator Stats'],
];

beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
});

afterEach(cleanup);

describe('validator and consensus list configs', () => {
    it('covers every Data menu path with the existing API endpoint key', () => {
        expect(configs.map(({ path, endpoint, title }) => [path, endpoint, title])).toEqual(expected);
        for (const config of configs) expect(listConfig(config.path)).toBe(config);
        expect(listConfig('validators').landing).toMatchObject({
            listTitle: 'All validators',
        });
    });

    it.each(configs)('renders $path through ListPage against its schema fixture', async (config) => {
        const fixture = schemaFixture(config.endpoint);
        const fixtureRows = fixture.data ?? fixture.checkpoints;
        const listFixture = fixture.data ? fixture : {
            ...fixture,
            data: fixtureRows,
            total: fixture.count,
        };
        const client = { read: vi.fn().mockResolvedValue(listFixture) };

        expect(fixtureRows).toHaveLength(1);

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
        expect(screen.getByText('Bitcoin (TBTC) · Testnet')).toBeTruthy();
        const table = await screen.findByRole('table');
        expect(within(table).getAllByRole('columnheader').map((header) => header.textContent))
            .toEqual(config.columns.map(({ label }) => label));
        expect(within(table).getAllByRole('row')).toHaveLength(fixtureRows.length + 1);
        expect(within(table).getAllByRole('cell')).toHaveLength(
            fixtureRows.length * config.columns.length,
        );
        expect(client.read).toHaveBeenCalledWith(
            config.endpoint,
            { COIN: 'TBTC' },
            { query: { limit: 10 } },
        );
    });

    it('retains the old columns without the legacy record counter', () => {
        expect(configs.map((config) => [
            config.path,
            config.columns.map(({ label }) => label),
        ])).toEqual([
            ['validators', ['Block', 'Time', 'Source', 'Signing Pubkey', 'Version', 'Stake Amount', 'Hub Address', 'Chains', 'Registration']],
            ['validator_capabilities', ['Updated', 'Signing Key', 'Capability', 'Qualified', 'Self-Test', 'Enabled', 'Qualified Block']],
            ['capability_snapshots', ['Time', 'Snapshot Block', 'Capability', 'Signing Key', 'Stake Weight', 'Source']],
            ['checkpoints', ['Block', 'Time', 'Seq', 'Snapshot Block', 'State Root', 'Block Merkle Root', 'Signers', 'View']],
            ['reorgs', ['Time', 'Height', 'Reorg ID', 'Affected Chains', 'Validators', 'Status']],
            ['rewards', ['Block', 'Time', 'Source', 'Signing Pubkey', 'Reward Type', 'Amount']],
            ['full_node_verifications', ['Block', 'Time', 'Signing Pubkey', 'Staking Source', 'Epoch Height', 'Target Height', 'Result', 'View']],
            ['slash_events', ['Block', 'Time', 'Slashed Pubkey', 'Contract', 'Token', 'Amount', 'Destination', 'View']],
            ['capability_slash_events', ['Block', 'Time', 'Slashed Pubkey', 'Capability', 'Amount', 'Submitter', 'View']],
            ['slash_proposals', ['Time', 'Validator', 'Offense', 'Round', 'Evidence Hash', 'Status']],
            ['attest_validator_stats', ['Validator', 'Provider', 'Fulfilled', 'Missed', 'Slashed', 'Quality Score', 'Last Block']],
        ]);
    });

    it('uses shared time and action cells for adapted validator fields', () => {
        const reorgs = configs.find(({ path }) => path === 'reorgs');
        const reorgTime = reorgs.columns.find(({ label }) => label === 'Time');
        const seconds = 1_767_225_600;

        expect(reorgTime.key).toBe('reorg_timestamp');
        expect(reorgTime.render({ reorg_timestamp: seconds * 1000 }, 0, {})).toEqual(
            timeCell('Time', 'reorg_timestamp').render({ reorg_timestamp: seconds }, 0, {}),
        );

        for (const [path, field] of [
            ['full_node_verifications', 'action_index'],
            ['slash_events', 'execution_index'],
            ['capability_slash_events', 'slash_action_index'],
        ]) {
            const config = configs.find((candidate) => candidate.path === path);
            const view = config.columns.find(({ label }) => label === 'View');
            const rendered = view.render({ [field]: '42' }, 0, { coin: 'TBTC' });

            expect(view).toMatchObject({ key: field, width: actionCell('View', field).width });
            expect(rendered.type).toBe('a');
            expect(rendered.props).toMatchObject({
                'aria-label': 'View action 42',
                href: '/TBTC/action/42',
                children: 'View',
            });
            expect(view.render({ [field]: null }, 0, { coin: 'TBTC' })).toBe(
                actionCell('View', field).render({ [field]: null }, 0, { coin: 'TBTC' }),
            );
        }
    });

    it('renders the proof request in the BTC validators ListPage header', () => {
        window.history.replaceState({}, '', '/BTC/validators');
        const config = configs.find(({ path }) => path === 'validators');
        const client = { read: vi.fn().mockResolvedValue(schemaFixture(config.endpoint)) };

        render(
            <ListPage
                coin="BTC"
                network="mainnet"
                path={config.path}
                client={client}
                pageConfig={config}
            />,
        );

        expect(screen.getByRole('button', { name: 'Request Proof' })).toBeTruthy();
        expect(screen.getByLabelText('BTC snapshot block height')).toBeTruthy();
    });
});

describe('validator-set proof request', () => {
    it('uses the existing validatorSetProof endpoint key for numeric BTC heights', async () => {
        const client = {
            read: vi.fn().mockResolvedValue({
                proof: {
                    height: 962500,
                    capabilities: { oracle_publish: {}, cross_chain: {} },
                },
            }),
        };

        render(<ValidatorSetProof coin="BTC" client={client} />);
        fireEvent.change(screen.getByLabelText('BTC snapshot block height'), {
            target: { value: '962500' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Request Proof' }));

        await waitFor(() => expect(client.read).toHaveBeenCalledWith(
            'validatorSetProof',
            { COIN: 'BTC' },
            { query: { height: '962500' } },
        ));
        expect((await screen.findByRole('status')).textContent).toBe(
            'Proof returned for height 962500 with 2 capabilities.',
        );
    });

    it('rejects non-numeric heights without sending a request', async () => {
        const client = { read: vi.fn() };

        render(<ValidatorSetProof coin="BTC" client={client} />);
        fireEvent.change(screen.getByLabelText('BTC snapshot block height'), {
            target: { value: 'tip' },
        });
        fireEvent.submit(screen.getByRole('button', { name: 'Request Proof' }).closest('form'));

        expect((await screen.findByRole('status')).textContent).toBe(
            'Enter a numeric BTC snapshot height.',
        );
        expect(client.read).not.toHaveBeenCalled();
    });

    it('omits validator-set proof controls from the TBTC validators header', () => {
        window.history.replaceState({}, '', '/TBTC/validators');
        const config = configs.find(({ path }) => path === 'validators');
        const client = { read: vi.fn().mockResolvedValue(schemaFixture(config.endpoint)) };

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path={config.path}
                client={client}
                pageConfig={config}
            />,
        );

        expect(screen.queryByText('Validator-set proofs are BTC-only')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Request Proof' })).toBeNull();
    });
});
