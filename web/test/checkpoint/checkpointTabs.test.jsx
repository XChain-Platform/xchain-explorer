// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ListTab } from '../../src/lists/ListTab.jsx';
import {
    fingerprintsTab,
    signaturesTab,
} from '../../src/pages/checkpoint/checkpointTabs.jsx';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

const params = { COIN: 'TBTC' };

function renderCheckpointTab(tab, record, verify, client) {
    return render(
        <ListTab
            client={client}
            params={params}
            tab={tab}
            columns={tab.columns}
            localRows={tab.localRows(record, verify)}
        />,
    );
}

describe('checkpoint tabs', () => {
    it('renders validator signatures locally with links, keys, and signing status', () => {
        const validators = [
            { source: 'tb1qvaldatra000000000000000000000000000000', pubkey: '0123456789abcdef01234567', weight: '1000' },
            { source: 'tb1qvaldatrc000000000000000000000000000000', pubkey: 'aaaaaaaaaaaaaaaaaaaaaaaa', weight: '2000' },
            { source: 'tb1qvaldatrd000000000000000000000000000000', pubkey: 'bbbbbbbbbbbbbbbbbbbbbbbb', weight: '3000' },
            { source: 'tb1qvaldatre000000000000000000000000000000', pubkey: 'cccccccccccccccccccccccc', weight: '4000' },
            { source: 'tb1qvaldatrf000000000000000000000000000000', pubkey: 'dddddddddddddddddddddddd', weight: null },
        ];
        const verify = {
            validators,
            valid_signers: validators.slice(0, 4).map(validator => validator.pubkey),
        };
        const client = { read: vi.fn() };

        renderCheckpointTab(signaturesTab, { block_index: 164616 }, verify, client);

        const rows = screen.getAllByRole('row').slice(1);
        expect(rows).toHaveLength(5);
        expect(screen.getAllByText('✓ Signed')).toHaveLength(4);
        expect(screen.getByText('Did not sign')).toBeTruthy();

        const validatorLink = within(rows[0]).getByRole('link');
        expect(validatorLink.getAttribute('href'))
            .toBe(`/TBTC/address/${validators[0].source}`);
        expect(screen.getByTitle(validators[0].pubkey).textContent)
            .toBe('0123456789…01234567');
        expect(client.read).not.toHaveBeenCalled();
    });

    it('renders ordered fingerprints locally and copies the full value', () => {
        const record = {
            block_index: 164616,
            ledger_hash: '11111111111111111111111111111111',
            actions_hash: '22222222222222222222222222222222',
            contract_hash: '33333333333333333333333333333333',
            state_root: '44444444444444444444444444444444',
            block_merkle_root: '55555555555555555555555555555555',
        };
        const values = [
            record.ledger_hash,
            record.actions_hash,
            record.contract_hash,
            record.state_root,
            record.block_merkle_root,
        ];
        const writeText = vi.fn();
        vi.stubGlobal('navigator', { clipboard: { writeText } });
        const client = { read: vi.fn() };

        renderCheckpointTab(fingerprintsTab, record, null, client);

        const rows = screen.getAllByRole('row').slice(1);
        expect(rows).toHaveLength(5);
        expect(rows.map(row => within(row).getAllByRole('cell')[0].textContent)).toEqual([
            'Balancesledger_hash',
            'Actionsactions_hash',
            'Contractscontract_hash',
            'Whole statestate_root',
            'Bitcoin blockblock_merkle_root',
        ]);
        values.forEach(value => expect(screen.getByTitle(value)).toBeTruthy());

        fireEvent.click(screen.getByRole('button', { name: 'Copy Balances' }));
        expect(writeText).toHaveBeenCalledWith(record.ledger_hash);
        expect(client.read).not.toHaveBeenCalled();
    });
});
