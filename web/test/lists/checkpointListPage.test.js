// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it, vi } from 'vitest';

import { readListPage } from '../../src/templates/listReads.js';
import { configs } from '../../src/templates/lists/validators.js';
import { schemaFixture } from '../helpers/schemaFixture.js';

const CHECKPOINTS = { path: 'checkpoints', endpoint: 'checkpoints', columns: [] };

describe('state checkpoint list page read', () => {
    it('reads non-empty rows from the endpoint paged response', async () => {
        const body = schemaFixture('checkpoints');
        const client = { read: vi.fn().mockResolvedValue(body) };
        const response = await readListPage({
            client,
            coin: 'TBTC',
            pageConfig: CHECKPOINTS,
            page: 1,
            rowsPerPage: 10,
        });

        expect(response.data).toHaveLength(1);
        expect(response.data[0]).toMatchObject({
            block_index: expect.any(String),
            created_at: expect.any(String),
            checkpoint_seq: expect.any(String),
            snapshot_block: expect.any(String),
            state_root: expect.any(String),
            block_merkle_root: expect.any(String),
            signer_count: expect.any(Number),
        });
        expect(response.total).toBe(1);
        expect(client.read).toHaveBeenCalledWith(
            'checkpoints',
            { COIN: 'TBTC' },
            { query: { limit: 10 } },
        );
    });

    it('returns an ISO created_at as unix seconds when the page maps rows', async () => {
        const body = schemaFixture('checkpoints');
        body.data = body.data.map((row) => ({ ...row, created_at: '2026-12-21T18:21:30.000Z' }));
        const client = { read: vi.fn().mockResolvedValue(body) };
        const pageConfig = configs.find((entry) => entry.path === 'checkpoints');
        expect(pageConfig?.mapRows).toBeTypeOf('function');
        const response = await readListPage({
            client,
            coin: 'TBTC',
            pageConfig,
            page: 1,
            rowsPerPage: 10,
        });

        expect(response.data[0].created_at).toBe(1797877290);
    });
});
