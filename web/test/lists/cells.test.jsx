// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import {
    actionCell,
    addressCell,
    amountCell,
    blockCell,
    detailsCell,
    locksCell,
    numberCell,
    textCell,
    timeCell,
    tokenCell,
} from '../../src/lists/cells.jsx';
import { DataTable } from '../../src/parts/DataTable.jsx';

afterEach(cleanup);

const context = { coin: 'TBTC', legacyBase: '/legacy' };
const address = 'tb1qabcdefghijklmnopqrstuvwx12345678';
const row = {
    action: 'SEND',
    amount: '5',
    block_index: 123456,
    count: 1234,
    details: { tick: 'XCHAIN', amount: '5', destination: 'tb1qdest' },
    lock_max_supply: 1,
    lock_mint: 0,
    nullable: null,
    source: 'tb1qsrc',
    timestamp: 1_704_067_200,
    tick: 'XCHAIN',
    owner: address,
};

describe('list cells', () => {
    it('renders the complete cell vocabulary with row context', () => {
        render(
            <DataTable
                context={context}
                columns={[
                    blockCell('Block'),
                    timeCell('Time'),
                    actionCell('Action'),
                    detailsCell('Details'),
                    addressCell('Address', 'owner'),
                    tokenCell('Token', 'tick', 'give_coin'),
                    amountCell('Amount', 'amount'),
                    numberCell('Count', 'count'),
                    textCell('Missing', 'nullable'),
                    locksCell('Locks'),
                ]}
                rows={[row]}
            />,
        );

        const cells = screen.getAllByRole('cell');
        const block = within(cells[0]).getByRole('link', { name: '123,456' });
        expect(block.getAttribute('href')).toBe('/legacy/TBTC/block/123456');
        expect(cells[1].querySelector('time').getAttribute('title')).toBe('2024-01-01 00:00 UTC');
        expect(cells[2].textContent).toBe('SEND');
        expect(cells[3].textContent).toBe('tb1qsrc sent 5 XCHAIN to tb1qdest');

        const addressLink = within(cells[4]).getByRole('link');
        expect(addressLink.getAttribute('href')).toBe(`/TBTC/address/${address}`);
        expect(addressLink.textContent).toBe('tb1qabcdef…12345678');
        expect(addressLink.getAttribute('title')).toBe(address);

        expect(within(cells[5]).getByRole('link', { name: 'XCHAIN' }).getAttribute('href'))
            .toBe('/TBTC/token/XCHAIN');
        expect(cells[6].textContent).toBe('5');
        expect(cells[7].textContent).toBe('1,234');
        expect(cells[8].textContent).toBe('–');
        expect(cells[9].textContent).toBe('max supply');
    });

    it('uses plain fallback token text and dashes for empty values', () => {
        render(
            <DataTable
                context={context}
                columns={[
                    tokenCell('Token', 'tick', 'give_coin'),
                    blockCell('Block'),
                    timeCell('Time'),
                    actionCell('Action'),
                    amountCell('Amount', 'amount'),
                    numberCell('Count', 'count'),
                    textCell('Text', 'text'),
                    addressCell('Address', 'address'),
                ]}
                rows={[{ give_coin: 'TBTC', tick: null }]}
            />,
        );

        const cells = screen.getAllByRole('cell');
        expect(cells[0].textContent).toBe('TBTC');
        expect(cells[0].querySelector('a')).toBeNull();
        for (const cell of cells.slice(1)) expect(cell.textContent).toBe('–');
    });
});
