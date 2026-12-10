// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';

import {
    fingerprintRows,
    signatureRows,
} from '../../src/pages/checkpoint/checkpointSheet.js';

describe('checkpointSheet', () => {
    it('builds ordered signature rows with shortened keys and formatted weights', () => {
        const validators = [
            { source: 'alpha', pubkey: '0123456789abcdef01234567', weight: '1000.75' },
            { source: 'beta', pubkey: 'aaaaaaaaaaaaaaaaaa', weight: null },
            { source: 'gamma', pubkey: 'bbbbbbbbbbbbbbbbbbbb', weight: '3.9' },
            { source: 'delta', pubkey: 'cccccccccccccccccccccccc', weight: '4' },
            { source: 'epsilon', pubkey: 'dddddddddddddddddddddddd', weight: '5' },
        ];
        const rows = signatureRows({
            validators,
            valid_signers: [
                validators[0].pubkey,
                validators[1].pubkey.toUpperCase(),
                validators[3].pubkey,
                validators[4].pubkey,
            ],
        });

        expect(rows).toEqual([
            {
                source: 'alpha',
                pubkey: validators[0].pubkey,
                key: '0123456789…01234567',
                weight: '1,000',
                signed: true,
            },
            {
                source: 'beta',
                pubkey: validators[1].pubkey,
                key: validators[1].pubkey,
                weight: null,
                signed: true,
            },
            {
                source: 'gamma',
                pubkey: validators[2].pubkey,
                key: 'bbbbbbbbbb…bbbbbbbb',
                weight: '3',
                signed: false,
            },
            {
                source: 'delta',
                pubkey: validators[3].pubkey,
                key: 'cccccccccc…cccccccc',
                weight: '4',
                signed: true,
            },
            {
                source: 'epsilon',
                pubkey: validators[4].pubkey,
                key: 'dddddddddd…dddddddd',
                weight: '5',
                signed: true,
            },
        ]);
    });

    it.each([
        null,
        {},
        { valid_signers: [] },
        'failed',
        { ok: false, validators: [{ pubkey: 'aa', weight: '1', source: 'alpha' }] },
    ])('returns no signature rows for an unavailable response', (verify) => {
        expect(signatureRows(verify)).toEqual([]);
    });

    it('builds the five ordered fingerprint rows', () => {
        const record = {
            ledger_hash: '11111111111111111111111111111111',
            actions_hash: '22222222222222222222222222222222',
            contract_hash: '33333333333333333333333333333333',
            state_root: '44444444444444444444444444444444',
            block_merkle_root: '55555555555555555555555555555555',
        };

        expect(fingerprintRows(record)).toEqual([
            {
                label: 'Balances',
                name: 'ledger_hash',
                value: record.ledger_hash,
                short: '111111111111…11111111',
            },
            {
                label: 'Actions',
                name: 'actions_hash',
                value: record.actions_hash,
                short: '222222222222…22222222',
            },
            {
                label: 'Contracts',
                name: 'contract_hash',
                value: record.contract_hash,
                short: '333333333333…33333333',
            },
            {
                label: 'Whole state',
                name: 'state_root',
                value: record.state_root,
                short: '444444444444…44444444',
            },
            {
                label: 'Bitcoin block',
                name: 'block_merkle_root',
                value: record.block_merkle_root,
                short: '555555555555…55555555',
            },
        ]);
    });

    it('returns null values for missing fingerprints', () => {
        const contract = fingerprintRows({ ledger_hash: 'ledger' })
            .find(row => row.name === 'contract_hash');

        expect(contract).toEqual({
            label: 'Contracts',
            name: 'contract_hash',
            value: null,
            short: null,
        });
    });
});
