// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DetailPage } from '../../src/templates/DetailPage.jsx';

afterEach(cleanup);

function config(overrides = {}) {
    return {
        type: 'checkpoint',
        endpoint: 'checkpoint',
        params: () => ({ INDEX: 164616 }),
        header: () => ({ title: 'Checkpoint' }),
        tabs: [],
        ...overrides,
    };
}

function renderDetail(pageConfig, client) {
    return render(
        <DetailPage
            coin="XCP"
            query="164616"
            client={client}
            pageConfig={pageConfig}
        />,
    );
}

describe('DetailPage response sharing', () => {
    it('shares header verification with functional local rows without another read', async () => {
        const record = { block_index: 164616 };
        const client = { read: vi.fn().mockResolvedValue(record) };
        const Header = ({ onVerify }) => (
            <button type="button" onClick={() => onVerify({ signers: ['a', 'b'] })}>
                Verify
            </button>
        );
        const pageConfig = config({
            headerComponent: Header,
            tabs: [{
                key: 'signatures',
                label: 'Signatures',
                columns: [{ key: 'name', label: 'Name' }],
                localRows: (pageRecord, verify) => (verify?.signers ?? []).map((name) => ({
                    name,
                    block_index: pageRecord.block_index,
                })),
            }],
        });

        renderDetail(pageConfig, client);

        expect(await screen.findByText('No signatures')).toBeTruthy();
        expect(client.read).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', { name: 'Verify' }));

        expect(screen.getByRole('cell', { name: 'a' })).toBeTruthy();
        expect(screen.getByRole('cell', { name: 'b' })).toBeTruthy();
        expect(client.read).toHaveBeenCalledTimes(1);
    });

    it('keeps reading a tab endpoint when no local row builder is configured', async () => {
        const record = { block_index: 164616 };
        const client = {
            read: vi.fn((endpoint) => Promise.resolve(endpoint === 'checkpoint'
                ? record
                : [{ name: 'remote' }])),
        };
        const pageConfig = config({
            tabs: [{
                key: 'remote',
                label: 'Remote',
                endpoint: 'checkpointRows',
                columns: [{ key: 'name', label: 'Name' }],
            }],
        });

        renderDetail(pageConfig, client);

        expect(await screen.findByRole('cell', { name: 'remote' })).toBeTruthy();
        await waitFor(() => expect(client.read).toHaveBeenCalledTimes(2));
        expect(client.read).toHaveBeenCalledWith(
            'checkpointRows',
            { COIN: 'XCP', INDEX: 164616 },
            { query: { limit: 10 } },
        );
    });
});
