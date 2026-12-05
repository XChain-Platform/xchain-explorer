// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import partStyles from '../../../src/parts/parts.module.css';
import { CheckpointHeader } from '../../../src/templates/details/CheckpointHeader.jsx';

afterEach(cleanup);

const checkpoint = {
    block_index: 164616,
    chain: 'BTC',
    network: 'testnet',
    checkpoint_seq: 82,
    created_at: '2026-12-03T12:59:06.000Z',
};

const verifiedResponse = {
    anchored: false,
    final: true,
    validators: ['validator-1', 'validator-2', 'validator-3', 'validator-4', 'validator-5'],
    quorum: 3,
    valid_sigs: 4,
    valid_signers: ['validator-1', 'validator-2', 'validator-3', 'validator-4'],
    verified: true,
};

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
        expect(fact('Anchored to Bitcoin').textContent).toBe('Not yet');
        expect(fact('Anchored to Bitcoin').firstElementChild.classList)
            .not.toContain(partStyles.success);
        expect(client.read).toHaveBeenCalledTimes(1);
        expect(client.read).toHaveBeenCalledWith('checkpointVerify', {
            COIN: 'TBTC',
            BLOCK_INDEX: 164616,
        });
        expect(onVerify).toHaveBeenCalledTimes(1);
        expect(onVerify).toHaveBeenCalledWith(verifiedResponse);
    });

    it('shows a muted failure when verification does not meet quorum', async () => {
        const response = { ...verifiedResponse, verified: false };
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
