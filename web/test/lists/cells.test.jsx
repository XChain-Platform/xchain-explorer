// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

        const tokenLink = within(cells[5]).getByRole('link', { name: 'XCHAIN' });
        expect(tokenLink.getAttribute('href')).toBe('/TBTC/token/XCHAIN');
        const tokenIcon = tokenLink.querySelector('img');
        expect(tokenIcon).not.toBeNull();
        expect(tokenIcon.nextSibling.textContent).toBe('XCHAIN');
        expect(tokenIcon.getAttribute('src')).toBe('/icon/BTC/testnet/XCHAIN.png');
        fireEvent.error(tokenIcon);
        expect(tokenIcon.getAttribute('src')).toBe('/icon/default.png');
        expect(cells[6].textContent).toBe('5');
        expect(cells[7].textContent).toBe('1,234');
        expect(cells[8].textContent).toBe('–');
        expect(within(cells[9]).getByLabelText('Max supply locked').classList.contains('lucide-coins'))
            .toBe(true);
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

    it('renders set lock icons in the canonical order with accessible names', () => {
        const lockNames = [
            'Max supply locked',
            'Mint locked',
            'Mint supply locked',
            'Max mint locked',
            'Description locked',
            'Sleep locked',
            'Callback locked',
        ];
        const lockClasses = [
            'lucide-coins',
            'lucide-printer',
            'lucide-landmark',
            'lucide-gauge',
            'lucide-info',
            'lucide-bed',
            'lucide-recycle',
        ];
        const cell = locksCell('Locks');
        const view = render(cell.render({
            lock_callback: '1',
            lock_sleep: true,
            lock_description: 1,
            lock_max_mint: '1',
            lock_mint_supply: true,
            lock_mint: 1,
            lock_max_supply: '1',
        }));
        const icons = [...view.container.querySelectorAll('svg')];

        expect(icons.map((icon) => icon.getAttribute('aria-label'))).toEqual(lockNames);
        expect(icons.map((icon) => icon.getAttribute('title'))).toEqual(lockNames);
        expect(icons.map((icon) => lockClasses.find((name) => icon.classList.contains(name))))
            .toEqual(lockClasses);
        expect(icons.map((icon) => icon.getAttribute('width'))).toEqual(Array(7).fill('15'));
        expect(view.container.firstChild.style.gap).toBe('8px');
        expect(view.container.firstChild.style.color).toBe('var(--xc-text-muted)');
    });

    it('renders None when no supported lock is set', () => {
        const cell = locksCell('Locks');
        const view = render(cell.render({ lock_mint: 0, lock_unknown: 1 }));

        expect(view.container.textContent).toBe('None');
        expect(view.container.querySelector('svg')).toBeNull();
    });
});
