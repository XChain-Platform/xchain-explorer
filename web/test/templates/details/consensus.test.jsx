// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DetailHeader, DetailPage } from '../../../src/templates/DetailPage.jsx';
import { detailConfig } from '../../../src/templates/detailRegistry.js';
import {
    CheckpointVerifyButton,
    configs,
} from '../../../src/templates/details/consensus.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

afterEach(cleanup);

const cases = [
    {
        type: 'anchor',
        detail: {
            action_index: 1401,
            chain: 'BTC',
            network: 'testnet',
            status: 'valid',
            timestamp: 1767225600,
            tx_hash: 'anchor-tx',
            version: 7,
        },
        heading: 'Anchor 1,401',
        headerValue: 'anchor-tx',
        row: {
            action_index: 1401,
            block_index: 2001,
            chain: 'BTC',
            network: 'testnet',
            timestamp: 1767225600,
            version: 7,
        },
        rowValue: 'BTC',
        viewAction: '1401',
    },
    {
        type: 'attestation',
        detail: {
            provider_id: 'weather-feed',
            request_id: 'request-27',
            response_status: 'fulfilled',
        },
        heading: 'Attestation request-27',
        headerValue: 'weather-feed',
        row: {
            action_index: 1402,
            block_index: 2002,
            provider_id: 'weather-feed',
            request_id: 'request-27',
            source: 'tb1qattestor',
            status: 'valid',
            timestamp: 1767225600,
            version: 1,
        },
        rowValue: 'request-27',
        viewAction: '1402',
    },
    {
        type: 'checkpoint',
        detail: {
            block_index: 2003,
            chain: 'BTC',
            checkpoint_seq: 81,
            network: 'testnet',
            snapshot_block: 1999,
            state_root: 'state-root-2003',
        },
        heading: "XChain's validators agreed on the state of XChain at Bitcoin block 2003",
        headerValue: 'state-root-2003',
        row: {
            block_index: 2003,
            checkpoint_seq: 81,
            created_at: 1767225600,
            signer_count: 3,
            snapshot_block: 1999,
            state_root: 'state-root-2003',
        },
        rowValue: 'state-root-2003',
    },
    {
        type: 'validator',
        detail: {
            active_stake: '125.5',
            block_index: 2004,
            signing_pubkey: 'validator-key-1',
            source: 'tb1qvalidator',
            status: 'active',
        },
        heading: 'Validator validator-key-1',
        headerValue: '125.5',
        row: {
            capability: 'oracle_publish',
            enabled: 1,
            qualified: 1,
            qualified_at_block: 1998,
            self_test_ok: 1,
            signing_pubkey: 'validator-key-1',
            updated_at: 1767225600,
        },
        rowValue: 'oracle_publish',
    },
];

const checkpointVerification = {
    anchored: true,
    final: true,
    quorum: 2,
    quorum_verified: true,
    valid_sigs: 3,
    valid_signers: ['checkpoint-key-1', 'checkpoint-key-2', 'checkpoint-key-3'],
    validators: [
        { pubkey: 'checkpoint-key-1', source: 'validator-1', weight: 1 },
        { pubkey: 'checkpoint-key-2', source: 'validator-2', weight: 1 },
        { pubkey: 'checkpoint-key-3', source: 'validator-3', weight: 1 },
    ],
    verification_status: 'verified',
    verified: true,
};

describe('consensus detail configs', () => {
    it('loads every config through the production detail registry', () => {
        for (const config of configs) {
            expect(detailConfig(config.type)).toBe(config);
        }
    });

    it('declares the four detail endpoints and route parameters', () => {
        expect(configs.map(({ type, endpoint }) => ({ type, endpoint }))).toEqual([
            { type: 'anchor', endpoint: 'anchor' },
            { type: 'attestation', endpoint: 'attestation' },
            { type: 'checkpoint', endpoint: 'checkpoint' },
            { type: 'validator', endpoint: 'validator' },
        ]);
        expect(configs.map((config) => config.params('detail-key')))
            .toEqual(configs.map(() => ({ QUERY: 'detail-key' })));
        expect(configs.map(({ type, tabs }) => ({
            type,
            tabs: tabs.map(({ endpoint }) => endpoint),
        }))).toEqual([
            { type: 'anchor', tabs: [] },
            { type: 'attestation', tabs: [] },
            { type: 'checkpoint', tabs: ['checkpointsRange'] },
            { type: 'validator', tabs: [] },
        ]);
    });

    it('does not put archive rows in the header sheet', () => {
        const anchor = configs.find(({ type }) => type === 'anchor');
        const root = 'ab'.repeat(32);
        const model = anchor.header({
            action_index: 7,
            chain: null,
            match_batch_seq: 4,
            network: 'testnet',
            row_count: 5,
            row_root: root,
            version: 3,
        }, 'TDOGE');
        const view = render(<DetailHeader model={model} />);

        expect(screen.queryByRole('link', { name: 'View proven archive rows' })).toBeNull();
        expect([...view.container.querySelectorAll('dt')].map((node) => node.textContent))
            .not.toContain('Rows');
    });

    it.each(cases)('renders the $type header and only filtered tab rows', async (testCase) => {
        const pageConfig = configs.find(({ type }) => type === testCase.type);
        const detail = schemaFixture(pageConfig.endpoint, testCase.detail);
        const list = { checkpoints: [testCase.row], count: 1 };
        const client = {
            read: vi.fn((endpoint) => Promise.resolve(
                endpoint === pageConfig.endpoint
                    ? detail
                    : endpoint === 'checkpointVerify' ? checkpointVerification : list
            )),
        };

        render(
            <DetailPage
                client={client}
                coin="TBTC"
                pageConfig={pageConfig}
                query="detail-key"
                type={pageConfig.type}
            />,
        );

        expect(await screen.findByRole('heading', { name: testCase.heading })).toBeTruthy();
        if (testCase.type === 'checkpoint') {
            expect(await screen.findByText('Verified')).toBeTruthy();
            expect(screen.getByText((content) => content.includes(
                "XChain's validators agreed on the state of XChain at Bitcoin block"
            ))).toBeTruthy();
            expect(screen.getByText('3 of 3 validators signed')).toBeTruthy();
            expect(screen.getByText('2 needed')).toBeTruthy();
        } else {
            expect(screen.getAllByText(testCase.headerValue).length).toBeGreaterThan(0);
        }
        expect(client.read).toHaveBeenCalledWith(
            pageConfig.endpoint,
            { COIN: 'TBTC', QUERY: 'detail-key' },
        );
        if (testCase.type === 'checkpoint') {
            fireEvent.click(screen.getByRole('tab', { name: 'Nearby checkpoints' }));
            let table = await screen.findByRole('table');
            expect(within(table).getByRole('link', { name: '2,003' })).toBeTruthy();
            expect(within(table).getAllByRole('row')).toHaveLength(2);
            expect(client.read).toHaveBeenCalledWith(
                'checkpointsRange',
                { COIN: 'TBTC' },
                { query: { from: 1978, to: 2028 } },
            );

            fireEvent.click(screen.getByRole('tab', { name: 'Fingerprints' }));
            table = screen.getByRole('table');
            expect(within(table).getByTitle('state-root-2003')).toBeTruthy();
            expect(within(table).getByRole('button', { name: 'Copy Whole state' })).toBeTruthy();
        } else {
            expect(screen.queryByRole('tablist')).toBeNull();
            expect(client.read).toHaveBeenCalledTimes(1);
        }
    });

    it('renders ISO checkpoint creation times in the header and table', async () => {
        const pageConfig = configs.find(({ type }) => type === 'checkpoint');
        const createdAt = '2026-12-03T12:59:06.000Z';
        const detail = schemaFixture('checkpoint', {
            block_index: 164616,
            chain: 'BTC',
            checkpoint_seq: 82,
            created_at: createdAt,
            network: 'testnet',
            snapshot_block: 164600,
            state_root: 'state-root-164616',
        });
        const list = {
            checkpoints: [{
                block_index: 164616,
                checkpoint_seq: 82,
                created_at: createdAt,
                signer_count: 3,
                snapshot_block: 164600,
                state_root: 'state-root-164616',
            }],
            count: 1,
        };
        const client = {
            read: vi.fn((endpoint) => Promise.resolve(
                endpoint === 'checkpoint' ? detail : list
            )),
        };

        render(
            <DetailPage
                client={client}
                coin="TBTC"
                pageConfig={pageConfig}
                query="164616"
                type="checkpoint"
            />,
        );

        expect(await screen.findByRole('heading', {
            name: "XChain's validators agreed on the state of XChain at Bitcoin block 164616",
        })).toBeTruthy();
        expect(screen.getByText('2026-12-03 12:59 UTC')).toBeTruthy();
        const table = await screen.findByRole('table');
        expect(within(table).getByTitle('2026-12-03 12:59 UTC')).toBeTruthy();
        expect(pageConfig.header({
            block_index: 164616,
            created_at: 'not-a-date',
        }).left).toContainEqual({ label: 'Created', value: '–' });
    });

    it('keeps checkpoint verification on demand', async () => {
        const client = {
            read: vi.fn().mockResolvedValue({
                anchored: true,
                quorum_verified: true,
                verification_status: 'verified',
                verified: true,
            }),
        };
        render(
            <CheckpointVerifyButton
                blockIndex="2003"
                client={client}
                coin="TBTC"
            />,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Verify Signatures' }));

        const status = await screen.findByRole('status');
        expect(status.textContent).toBe('Signatures meet quorum.');
        expect(status.className).toContain('alert-success');
        expect(status.getAttribute('title')).toBeNull();
        expect(client.read).toHaveBeenCalledWith('checkpointVerify', {
            COIN: 'TBTC',
            BLOCK_INDEX: '2003',
        });
    });

    it('warns when signatures meet quorum without independent anchors', async () => {
        const client = { read: vi.fn().mockResolvedValue({
            anchored: false,
            quorum_verified: true,
            verification_status: 'unanchored',
            verified: false,
        }) };
        render(<CheckpointVerifyButton blockIndex="2003" client={client} coin="TBTC" />);

        fireEvent.click(screen.getByRole('button', { name: 'Verify Signatures' }));

        const status = await screen.findByRole('status');
        expect(status.textContent).toBe('Quorum met, not anchored');
        expect(status.getAttribute('title')).toBe('Unanchored. Signatures meet quorum against the hub-mirrored validator set, but neither that set nor the checkpoint is independently anchored here.');
        expect(status.className).toContain('alert-warning');
    });

    it('reports a failed checkpoint quorum', async () => {
        const client = { read: vi.fn().mockResolvedValue({
            anchored: false,
            quorum_verified: false,
            verification_status: 'unverified',
            verified: false,
        }) };
        render(<CheckpointVerifyButton blockIndex="2003" client={client} coin="TBTC" />);

        fireEvent.click(screen.getByRole('button', { name: 'Verify Signatures' }));

        const status = await screen.findByRole('status');
        expect(status.textContent).toBe('Signatures did not meet quorum.');
        expect(status.className).toContain('alert-warning');
        expect(status.getAttribute('title')).toBeNull();
    });
});
