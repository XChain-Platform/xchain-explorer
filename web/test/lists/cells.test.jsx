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
    contractCell,
    detailsCell,
    locksCell,
    numberCell,
    textCell,
    timeCell,
    tokenCell,
} from '../../src/lists/cells.jsx';
import cellStyles from '../../src/lists/cells.module.css';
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
        expect(block.getAttribute('href')).toBe('/TBTC/block/123456');
        expect(cells[1].querySelector('time').getAttribute('title')).toBe('2024-01-01 00:00 UTC');
        expect(cells[2].textContent).toBe('SEND');
        expect(cells[3].textContent).toBe('tb1qsrc sent 5 XCHAIN to tb1qdest');

        const addressLink = within(cells[4]).getByRole('link');
        expect(addressLink.getAttribute('href')).toBe(`/TBTC/address/${address}`);
        expect(addressLink.textContent).toBe('tb1qab…345678');
        expect(addressLink.getAttribute('title')).toBe(address);
        expect(addressLink.querySelector(`.${cellStyles.linkedAddress}`)).not.toBeNull();

        expect(within(cells[5]).getByRole('link', { name: 'XCHAIN' }).getAttribute('href'))
            .toBe('/TBTC/token/XCHAIN');
        expect(cells[6].textContent).toBe('5');
        expect(cells[7].textContent).toBe('1,234');
        expect(cells[8].textContent).toBe('–');
        expect(cells[9].textContent).toBe('max supply');
    });

    it('links a contract caller to the contract chain on the current network', () => {
        render(
            <DataTable
                context={context}
                columns={[addressCell('Caller', 'caller')]}
                rows={[{ caller: 'C:BTC:49' }]}
            />,
        );

        const link = screen.getByRole('link', { name: 'C:BTC:49' });
        expect(link.getAttribute('href')).toBe('/TBTC/contract/49');
        expect(link.textContent).toBe('C:BTC:49');
    });

    it('links a formatted contract index to its contract page', () => {
        render(
            <DataTable
                context={context}
                columns={[contractCell('Contract', 'contract_index')]}
                rows={[{ contract_index: 563 }]}
            />,
        );

        const link = screen.getByRole('link', { name: '563' });
        expect(link.getAttribute('href')).toBe('/TBTC/contract/563');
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
                    contractCell('Contract', 'contract_index'),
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
