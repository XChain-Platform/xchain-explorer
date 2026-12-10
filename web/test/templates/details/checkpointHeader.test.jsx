// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import partStyles from '../../../src/parts/parts.module.css';
import { DetailPage } from '../../../src/templates/DetailPage.jsx';
import { CheckpointHeader } from '../../../src/templates/details/CheckpointHeader.jsx';
import { configs } from '../../../src/templates/details/consensus.js';

afterEach(cleanup);

const checkpoint = {
    block_index: 164616,
    chain: 'BTC',
    network: 'testnet',
    checkpoint_seq: 82,
    created_at: '2026-12-03T12:59:06.000Z',
};

const verifiedResponse = {
    anchored: true,
    final: true,
    quorum_verified: true,
    verification_status: 'verified',
    validators: ['validator-1', 'validator-2', 'validator-3', 'validator-4', 'validator-5'],
    quorum: 3,
    valid_sigs: 4,
    valid_signers: ['validator-1', 'validator-2', 'validator-3', 'validator-4'],
    verified: true,
};
const unanchoredDetail = [
    'Unanchored. Signatures meet quorum against the hub-mirrored validator set,',
    'but neither that set nor the checkpoint is independently anchored here.',
].join(' ');

function fact(label) {
    return screen.getByText(label).closest('div').querySelector('dd');
}

describe('CheckpointHeader', () => {
    it('renders the notarized receipt and shares its one verification response', async () => {
        const client = { read: vi.fn().mockResolvedValue(verifiedResponse) };
        const onVerify = vi.fn();

        render(
            <CheckpointHeader
                data={checkpoint}
                coin="TBTC"
                client={client}
                onVerify={onVerify}
            />,
        );

        expect(await screen.findByText('Verified')).toBeTruthy();
        expect(screen.getByText((content) => (
            content.includes("XChain's validators agreed on the state of XChain at Bitcoin block")
        ))).toBeTruthy();
        expect(screen.getAllByRole('link', { name: '164616' })).toHaveLength(2);
        for (const link of screen.getAllByRole('link', { name: '164616' })) {
            expect(link.getAttribute('href')).toBe('/TBTC/block/164616');
        }
        expect(screen.getByText('signatures checked on load')).toBeTruthy();
        expect(screen.getByText('4 of 5 validators signed')).toBeTruthy();
        expect(screen.getByText('3 needed')).toBeTruthy();
        expect(screen.getByText('Bitcoin · Testnet')).toBeTruthy();
        expect(screen.getByText('2026-12-03 12:59 UTC')).toBeTruthy();
        expect(screen.getByText('#82')).toBeTruthy();
        expect(fact('Final').textContent).toBe('Yes');
        expect(fact('Final').firstElementChild.classList).toContain(partStyles.success);
        expect(fact('Anchored to Bitcoin').textContent).toBe('Yes');
        expect(fact('Anchored to Bitcoin').firstElementChild.classList)
            .toContain(partStyles.success);
        expect(client.read).toHaveBeenCalledTimes(1);
        expect(client.read).toHaveBeenCalledWith('checkpointVerify', {
            COIN: 'TBTC',
            BLOCK_INDEX: 164616,
        });
        expect(onVerify).toHaveBeenCalledTimes(1);
        expect(onVerify).toHaveBeenCalledWith(verifiedResponse);
    });

    it('warns when quorum is met without independent anchors', async () => {
        const response = {
            ...verifiedResponse,
            anchored: false,
            verification_status: 'unanchored',
            verified: true,
        };
        const client = { read: vi.fn().mockResolvedValue(response) };

        render(
            <CheckpointHeader data={checkpoint} coin="TBTC" client={client} onVerify={vi.fn()} />,
        );

        const warning = await screen.findByRole('status');
        expect(warning.textContent).toBe('Quorum met, not anchored');
        expect(warning.firstElementChild.className).toMatch(/warning/);
        expect(warning.getAttribute('title')).toBe(unanchoredDetail);
        expect(screen.queryByText('Verified')).toBeNull();
        expect(screen.queryByText('signatures checked on load')).toBeNull();
    });

    it('shows a muted failure when verification does not meet quorum', async () => {
        const response = {
            ...verifiedResponse,
            anchored: false,
            quorum_verified: false,
            verification_status: 'unverified',
            verified: false,
        };
        const client = { read: vi.fn().mockResolvedValue(response) };

        render(
            <CheckpointHeader data={checkpoint} coin="TBTC" client={client} onVerify={vi.fn()} />,
        );

        expect(await screen.findByText('Could not verify')).toBeTruthy();
        expect(screen.queryByText('Verified')).toBeNull();
        expect(client.read).toHaveBeenCalledTimes(1);
    });

    it('shows No when the checkpoint is not final', async () => {
        const client = {
            read: vi.fn().mockResolvedValue({ ...verifiedResponse, final: false }),
        };

        render(
            <CheckpointHeader data={checkpoint} coin="TBTC" client={client} onVerify={vi.fn()} />,
        );

        await waitFor(() => expect(fact('Final').textContent).toBe('No'));
        expect(fact('Final').firstElementChild.classList).not.toContain(partStyles.success);
        expect(client.read).toHaveBeenCalledTimes(1);
    });

    it('shows a dash when finality is unknown', async () => {
        const client = {
            read: vi.fn().mockResolvedValue({ ...verifiedResponse, final: null }),
        };

        render(
            <CheckpointHeader data={checkpoint} coin="TBTC" client={client} onVerify={vi.fn()} />,
        );

        await screen.findByText('Verified');
        expect(fact('Final').textContent).toBe('–');
        expect(client.read).toHaveBeenCalledTimes(1);
    });

    it('shows Yes when the checkpoint is anchored to Bitcoin', async () => {
        const client = {
            read: vi.fn().mockResolvedValue({ ...verifiedResponse, anchored: true }),
        };

        render(
            <CheckpointHeader data={checkpoint} coin="TBTC" client={client} onVerify={vi.fn()} />,
        );

        await waitFor(() => expect(fact('Anchored to Bitcoin').textContent).toBe('Yes'));
        expect(fact('Anchored to Bitcoin').firstElementChild.classList)
            .toContain(partStyles.success);
        expect(client.read).toHaveBeenCalledTimes(1);
    });

    it('shows the same muted failure without exposing a rejected read as an error', async () => {
        const client = { read: vi.fn().mockRejectedValue(new Error('private read failure')) };
        const onVerify = vi.fn();

        render(
            <CheckpointHeader
                data={checkpoint}
                coin="TBTC"
                client={client}
                onVerify={onVerify}
            />,
        );

        expect(await screen.findByText('Could not verify')).toBeTruthy();
        expect(screen.queryByRole('alert')).toBeNull();
        expect(screen.queryByText('private read failure')).toBeNull();
        expect(screen.getByText('– of – validators signed')).toBeTruthy();
        expect(screen.getByText('– needed')).toBeTruthy();
        expect(fact('Final').textContent).toBe('–');
        expect(fact('Anchored to Bitcoin').textContent).toBe('–');
        expect(client.read).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(onVerify).not.toHaveBeenCalled());
    });
});

describe('checkpoint page through DetailPage', () => {
    it('shares one verification read between its header and local tabs', async () => {
        const hashes = {
            ledger_hash: '1111111111111111111111111111111111111111111111111111111111111111',
            actions_hash: '2222222222222222222222222222222222222222222222222222222222222222',
            contract_hash: '3333333333333333333333333333333333333333333333333333333333333333',
            state_root: '4444444444444444444444444444444444444444444444444444444444444444',
            block_merkle_root: '5555555555555555555555555555555555555555555555555555555555555555',
        };
        const record = { ...checkpoint, ...hashes };
        const validators = [
            { pubkey: `02${'1'.repeat(64)}`, weight: '1000', source: 'tb1qvalidator1' },
            { pubkey: `02${'2'.repeat(64)}`, weight: '2000', source: 'tb1qvalidator2' },
            { pubkey: `02${'3'.repeat(64)}`, weight: '3000', source: 'tb1qvalidator3' },
            { pubkey: `02${'4'.repeat(64)}`, weight: '4000', source: 'tb1qvalidator4' },
            { pubkey: `02${'5'.repeat(64)}`, weight: '5000', source: 'tb1qvalidator5' },
        ];
        const verification = {
            anchored: true,
            final: true,
            quorum_verified: true,
            verification_status: 'verified',
            validators,
            quorum: 3,
            valid_sigs: 4,
            valid_signers: validators.slice(0, 4).map(({ pubkey }) => pubkey),
            verified: true,
        };
        const client = {
            read: vi.fn((endpoint) => {
                if (endpoint === 'checkpoint') return Promise.resolve(record);
                if (endpoint === 'checkpointVerify') return Promise.resolve(verification);
                if (endpoint === 'checkpointsRange') {
                    return Promise.resolve({ checkpoints: [record], count: 1 });
                }
                return Promise.reject(new Error(`Unexpected endpoint: ${endpoint}`));
            }),
        };
        const pageConfig = configs.find(({ type }) => type === 'checkpoint');
        const writeText = vi.fn();
        vi.stubGlobal('navigator', { clipboard: { writeText } });

        render(
            <DetailPage
                client={client}
                coin="TBTC"
                pageConfig={pageConfig}
                query="164616"
            />,
        );

        expect(await screen.findByText('Verified')).toBeTruthy();
        expect(screen.getByText('4 of 5 validators signed')).toBeTruthy();
        expect(screen.getByText('3 needed')).toBeTruthy();
        expect(fact('Anchored to Bitcoin').textContent).toBe('Yes');
        expect(screen.getAllByRole('tab').map(tab => tab.textContent)).toEqual([
            'Signatures',
            'Nearby checkpoints',
            'Fingerprints',
        ]);

        let table = await screen.findByRole('table');
        expect(within(table).getAllByRole('row').slice(1)).toHaveLength(5);
        expect(within(table).getAllByText('✓ Signed')).toHaveLength(4);
        expect(within(table).getByText('Did not sign')).toBeTruthy();

        fireEvent.click(screen.getByRole('tab', { name: 'Fingerprints' }));
        table = screen.getByRole('table');
        expect(within(table).getAllByRole('row').slice(1)).toHaveLength(5);
        const copyButtons = within(table).getAllByRole('button', { name: /^Copy / });
        expect(copyButtons).toHaveLength(5);
        copyButtons.forEach(button => fireEvent.click(button));
        expect(writeText.mock.calls).toEqual(Object.values(hashes).map(hash => [hash]));

        fireEvent.click(screen.getByRole('tab', { name: 'Signatures' }));
        expect(screen.getByRole('table')).toBeTruthy();
        const verificationReads = client.read.mock.calls.filter(
            ([endpoint]) => endpoint === 'checkpointVerify',
        );
        expect(verificationReads).toHaveLength(1);
        expect(verificationReads[0]).toEqual([
            'checkpointVerify',
            { COIN: 'TBTC', BLOCK_INDEX: 164616 },
        ]);

        vi.unstubAllGlobals();
    });
});
