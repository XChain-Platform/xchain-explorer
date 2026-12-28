// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DetailHeader, DetailPage } from '../../../src/templates/DetailPage.jsx';
import partStyles from '../../../src/parts/parts.module.css';
import { detailConfig } from '../../../src/templates/detailRegistry.js';
import {
    CheckpointVerifyButton,
    configs,
} from '../../../src/templates/details/consensus.js';
import { AnchorArchiveCard } from '../../../src/templates/details/AnchorArchiveCard.jsx';
import archiveStyles from '../../../src/templates/details/anchorArchiveCard.module.css';
import { schemaFixture } from '../../helpers/schemaFixture.js';

afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
});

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

    it('does not add a checkpointed-blocks card to the anchor header', async () => {
        const data = {
            action_index: 53600,
            block_index_doge: 6515022,
            chain: 'BTC',
            checkpoint_seq: 981739,
            network: 'mainnet',
            sections: [
                { section_index: 0, chain: 'BTC', block_index: 981733, checkpoint_seq: 981739 },
                { section_index: 1, chain: 'DOGE', block_index: 6515013, checkpoint_seq: 981739 },
                { section_index: 2, chain: 'LTC', block_index: 3236817, checkpoint_seq: 981739 },
            ],
            status: 'valid',
            version: 3,
        };
        const pageConfig = configs.find(({ type }) => type === 'anchor');
        render(<DetailPage
            client={{ read: vi.fn(() => Promise.resolve(data)) }}
            coin="DOGE"
            pageConfig={pageConfig}
            query="53600"
            type="anchor"
        />);

        expect(await screen.findByRole('heading', { name: 'Anchor 53,600' })).toBeTruthy();
        expect(screen.queryByRole('heading', { name: 'Checkpointed blocks' })).toBeNull();
    });

    it('shows the form-2 match archive and its anchored rows link', async () => {
        const root = 'ab'.repeat(32);
        const archive = {
            chain: null,
            match_batch_seq: 19,
            match_count: 1234,
            network: 'testnet',
            row_count: 123,
            row_root: root,
            status: 'valid',
        };
        const data = {
            action_index: 77,
            block_index_doge: 70000000,
            chain: 'BTC',
            network: 'testnet',
            sections: [{ chain: 'BTC', status: 'valid' }, archive],
            version: 3,
        };
        const pageConfig = configs.find(({ type }) => type === 'anchor');
        const client = { read: vi.fn(() => Promise.resolve(data)) };
        render(<DetailPage
            client={client}
            coin="TDOGE"
            pageConfig={pageConfig}
            query="archive-anchor"
            type="anchor"
        />);
        const heading = await screen.findByRole('heading', { name: 'Match Archive' });
        const card = heading.closest('section');

        expect(within(card).getByText('19')).toBeTruthy();
        expect(within(card).getByText('1,234')).toBeTruthy();
        expect(within(card).getByText(root)).toBeTruthy();
        expect(within(card).getByText('123')).toBeTruthy();
        expect(within(card).getByRole('link', { name: 'View proven archive rows' })
            .getAttribute('href')).toBe(`/TDOGE/anchor_rows/testnet/${root}`);
        expect(client.read).toHaveBeenCalledWith(
            'anchor',
            { COIN: 'TDOGE', QUERY: 'archive-anchor' },
        );
    });

    it('keeps form-1 archives free of form-2 rows', () => {
        render(<AnchorArchiveCard coin="TDOGE" data={{
            block_index_doge: 70000000,
            chain: null,
            match_batch_seq: 18,
            match_count: 9,
            network: 'testnet',
            version: 1,
        }} />);
        const card = screen.getByRole('heading', { name: 'Match Archive' }).closest('section');

        expect(within(card).queryByText('Row Root')).toBeNull();
        expect(within(card).queryByText('Row Count')).toBeNull();
        expect(within(card).queryByText('Rows')).toBeNull();
        expect(within(card).queryByRole('link', { name: 'View proven archive rows' })).toBeNull();
    });

    it('hides the match archive when the legacy page hid it', () => {
        render(<AnchorArchiveCard coin="TDOGE" data={{
            block_index_doge: 70000000,
            chain: 'BTC',
            match_batch_seq: null,
            network: 'testnet',
            sections: [{ chain: 'BTC', status: 'valid' }],
            version: 3,
        }} />);

        expect(screen.queryByRole('heading', { name: 'Match Archive' })).toBeNull();
        expect(screen.queryByText('This anchor carries no match archive.')).toBeNull();
    });

    it('uses hyphens for null batch sequence and match count', () => {
        render(<AnchorArchiveCard coin="TDOGE" data={{
            block_index_doge: 70000000,
            chain: null,
            match_batch_seq: null,
            match_count: null,
            network: 'testnet',
            version: 1,
        }} />);
        const card = screen.getByRole('heading', { name: 'Match Archive' }).closest('section');
        const values = [...card.querySelectorAll('dd')].map((node) => node.textContent);

        expect(values.slice(0, 2)).toEqual(['-', '-']);
    });

    it('keeps the develop anchor header rows unchanged', () => {
        const anchor = configs.find(({ type }) => type === 'anchor');
        const model = anchor.header({
            chain: 'BTC',
            checkpoint_seq: 12,
            action_index: 77,
            network: 'testnet',
            sections: [
                { chain: 'BTC', status: 'valid' },
                { chain: null, match_batch_seq: 19, status: 'invalid_archive' },
            ],
            status: 'valid',
            tx_hash: 'anchor-tx',
            version: 3,
        });

        expect(model.left).toEqual([
            { label: 'Action', value: '77' },
            { label: 'Version', value: '3' },
            { label: 'Status', value: 'valid' },
            { label: 'Time', value: '–' },
        ]);
        expect(model.right).toEqual([
            { label: 'Chain', value: 'BTC' },
            { label: 'Network', value: 'testnet' },
            { label: 'Transaction', value: 'anchor-tx' },
            { label: 'Checkpoint Seq', value: '12' },
        ]);
    });

    it('matches legacy archive notes and chunk cell rendering', () => {
        render(<AnchorArchiveCard coin="TBTC" data={{
            action_index: 77,
            archive_b64_length: 1200,
            batch_crc32: 'abcd1234',
            block_index_doge: 70000000,
            chain: null,
            chunks: [{
                action_index: 78,
                archive_b64_length: 200,
                block_index_doge: 70000001,
                status: 'invalid: VERSION (unknown)',
                version: 0,
            }],
            match_batch_seq: 19,
            match_count: 4,
            network: 'testnet',
            version: 1,
        }} />);
        const note = screen.getByText(
            'The compressed archive body itself is not served here; check a copy against the batch CRC32 above.',
        );
        const status = screen.getByText('invalid: VERSION (unknown)');

        expect(note.classList).toContain(archiveStyles.note);
        expect(screen.getByText('v?')).toBeTruthy();
        expect(status.classList).toContain(partStyles.tag);
        expect(status.classList).toContain(partStyles.danger);
        expect(screen.getByRole('link', { name: '70,000,001' }).getAttribute('href'))
            .toBe('/TDOGE/block/70000001');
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
