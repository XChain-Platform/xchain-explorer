/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { describe, expect, it } from 'vitest';

import {
    actionHeader,
    actionTitle,
    balanceRows,
    detailRows,
    emittedByText,
    feeRows,
} from '../../src/pages/action/actionSheet.js';
import actionRecord from '../fixtures/testnet/TBTC_api_action_566-2c40ed38f9ee.json';

const action = actionRecord.body;

describe('actionSheet', () => {
    it('builds the fixture title and ordered header columns', () => {
        const header = actionHeader(action);

        expect(actionTitle(action)).toBe('EXECUTE 566');
        expect(header.left.map(row => row.label)).toEqual([
            'Action',
            'Action index',
            'Status',
            'Block',
            'Time',
        ]);
        expect(header.left.find(row => row.label === 'Status')?.value).toBe('valid');
        expect(header.right.map(row => row.label)).toEqual([
            'Transaction',
            'Source',
            'Fee',
        ]);
        expect(header.right.find(row => row.label === 'Fee')?.value).toEqual({
            amount: '0.01399',
            tick: 'XCHAIN',
        });
    });

    it('builds the balance and fee tab rows from the fixture', () => {
        expect(balanceRows(action.credits)).toEqual([]);
        expect(balanceRows(action.debits)).toEqual([
            {
                address: 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl',
                tick: 'XCHAIN',
                amount: '0.01399',
            },
        ]);
        expect(balanceRows(action.escrows)).toEqual([]);

        const rows = feeRows(action.fee);
        expect(rows.map(row => row.label)).toEqual(expect.arrayContaining([
            'Source',
            'Tick',
            'XChain Amount',
        ]));
        expect(rows.some(row => row.label === 'Destination')).toBe(false);
    });

    it('builds primitive detail rows while excluding page-owned fields', () => {
        const rows = detailRows(action);

        expect(rows).toEqual(expect.arrayContaining([
            { label: 'Gas used', kind: 'text', value: '1399' },
            { label: 'Tx data', kind: 'mono', value: action.tx_data },
        ]));
        expect(rows.some(row => row.label === 'Runtime')).toBe(false);
        expect(rows.some(row => row.label === 'Emissions')).toBe(false);
        expect(rows.some(row => row.label === 'Error message')).toBe(false);
    });

    it('formats emitted actions and invalid status reasons', () => {
        const emittedBy = {
            execution_index: '566',
            contract_index: '563',
            position: 0,
        };

        expect(emittedByText(emittedBy)).toBe('EXECUTE 566 on contract 563');
        expect(emittedByText({ execution_index: '566' })).toBe('EXECUTE 566');
        expect(emittedByText(null)).toBeNull();

        const emittedHeader = actionHeader({
            tx_hash: 'hash',
            source: 'source',
            emitted_by: emittedBy,
        });
        expect(emittedHeader.right).toEqual([
            { label: 'Transaction', kind: 'hash', value: 'hash' },
            { label: 'Source', kind: 'address', value: 'source' },
            {
                label: 'Emitted by',
                kind: 'text',
                value: 'EXECUTE 566 on contract 563',
            },
        ]);

        const invalidHeader = actionHeader({
            status: 'invalid',
            status_reason: 'insufficient funds',
        });
        expect(invalidHeader.left).toEqual([
            {
                label: 'Status',
                kind: 'status',
                value: 'insufficient funds',
            },
        ]);
        expect(actionTitle({})).toBe('');
    });
});
