// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md.

'use strict';

const assert = require('assert');
const {
    checkpointRangeResponse,
} = require('../../../../src/http/proof_server/checkpoint_range.js');

describe('SPV checkpoint range response', function () {
    it('includes the display fields declared for nearby checkpoint rows', async function () {
        const rows = [
            {
                chain: 'BTC', network: 'regtest', block_index: 100, checkpoint_seq: 7,
                snapshot_block: 99, created_at: '2026-12-03T12:59:06.000Z',
                validator_signatures: JSON.stringify([{ pubkey: 'a' }, { pubkey: 'b' }]),
            },
            {
                chain: 'BTC', network: 'regtest', block_index: 101, checkpoint_seq: 8,
                snapshot_block: 100, created_at: 1796302746,
                validator_signatures: [{ pubkey: 'c' }],
            },
        ];
        const proofServer = {
            shapeCheckpoint(row) {
                return {
                    block_index: String(row.block_index),
                    validator_signatures: Array.isArray(row.validator_signatures)
                        ? row.validator_signatures : JSON.parse(row.validator_signatures),
                };
            },
        };

        const result = checkpointRangeResponse(proofServer, rows);
        assert.strictEqual(result.count, 2);
        assert.deepStrictEqual(result.checkpoints.map(row => ({
            block_index: row.block_index,
            created_at: row.created_at,
            signer_count: row.signer_count,
        })), [
            { block_index: '100', created_at: '2026-12-03T12:59:06.000Z', signer_count: 2 },
            { block_index: '101', created_at: 1796302746, signer_count: 1 },
        ]);
    });
});
