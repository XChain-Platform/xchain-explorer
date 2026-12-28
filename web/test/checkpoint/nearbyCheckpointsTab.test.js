// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';

import { nearbyCheckpointsTab } from '../../src/pages/checkpoint/nearbyCheckpointsTab.js';

describe('nearbyCheckpointsTab', () => {
    it('defines the nearby checkpoint range tab', () => {
        expect(nearbyCheckpointsTab).toMatchObject({
            key: 'checkpoints',
            label: 'Nearby checkpoints',
            endpoint: 'checkpointsRange',
            unpaged: true,
        });
        expect(Object.isFrozen(nearbyCheckpointsTab)).toBe(true);
    });

    it('queries a range around the checkpoint block', () => {
        expect(nearbyCheckpointsTab.query({}, { block_index: 164616 })).toEqual({
            from: 164591,
            to: 164641,
        });
        expect(nearbyCheckpointsTab.query({}, {})).toEqual({});
    });

    it('maps the checkpoint list response', () => {
        const checkpoints = [{ block_index: 164615 }, { block_index: 164616 }];

        expect(nearbyCheckpointsTab.mapResponse({ checkpoints, count: 2 })).toEqual({
            rows: checkpoints,
            total: 2,
        });
    });

    it('normalizes checkpoint timestamps to whole unix seconds', () => {
        expect(nearbyCheckpointsTab.mapRows([
            { created_at: '2026-12-03T12:59:06.000Z' },
            { created_at: '1796302746' },
        ])).toEqual([
            { created_at: 1796302746 },
            { created_at: 1796302746 },
        ]);
    });

    it('preserves populated range fields used by the Time and Signers columns', () => {
        const response = nearbyCheckpointsTab.mapResponse({
            checkpoints: [{
                block_index: '164616', checkpoint_seq: '17', snapshot_block: '164600',
                validator_signatures: [{ pubkey: 'a' }, { pubkey: 'b' }],
                created_at: '2026-12-03T12:59:06.000Z', signer_count: 2,
            }],
            count: 1,
        });
        const rows = nearbyCheckpointsTab.mapRows(response.rows);

        expect(rows[0]).toMatchObject({ created_at: 1796302746, signer_count: 2 });
        expect(rows[0].validator_signatures).toHaveLength(2);
    });

    it('maps unreadable timestamps to null', () => {
        expect(nearbyCheckpointsTab.mapRows([
            { created_at: 'not-a-time' },
        ])).toEqual([
            { created_at: null },
        ]);
    });

    it('identifies the checkpoint row for the current record', () => {
        const record = { block_index: 164616 };

        expect(nearbyCheckpointsTab.currentRow({ block_index: 164616 }, record)).toBe(true);
        expect(nearbyCheckpointsTab.currentRow({ block_index: '164616' }, record)).toBe(true);
        expect(nearbyCheckpointsTab.currentRow({ block_index: 164615 }, record)).toBe(false);
        expect(nearbyCheckpointsTab.currentRow({ block_index: '0x28308' }, record)).toBe(false);
        expect(nearbyCheckpointsTab.currentRow({ block_index: '0o501410' }, record)).toBe(false);
        expect(nearbyCheckpointsTab.currentRow({
            block_index: '0b101000001100001000',
        }, record)).toBe(false);
        expect(nearbyCheckpointsTab.currentRow({ block_index: 164616 }, null)).toBe(false);
        expect(nearbyCheckpointsTab.currentRow({ block_index: 164616 }, {})).toBe(false);
    });

    it('defines the checkpoint columns in display order', () => {
        expect(nearbyCheckpointsTab.columns.map(column => column.label)).toEqual([
            'Block',
            'Time',
            'Checkpoint Seq',
            'Snapshot Block',
            'State Root',
            'Block Merkle Root',
            'Signers',
        ]);
    });
});
