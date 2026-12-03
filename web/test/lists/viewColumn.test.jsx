// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import {
    ADDRESS_COLUMNS,
    TOKEN_COLUMNS,
    VIEW_LISTS,
    columnsFor,
} from '../../src/lists/columns.js';
import { DataTable } from '../../src/parts/DataTable.jsx';

afterEach(cleanup);

function renderRows(columns, rows) {
    render(<DataTable columns={columns} context={{ coin: 'TBTC' }} rows={rows} />);
}

describe('list View column', () => {
    it('links token History actions without replacing block or token links', () => {
        renderRows(columnsFor('token', 'history'), [{
            action: 'ISSUE',
            action_index: 593,
            block_index: 840_000,
            tick: 'XCHAIN',
        }]);

        expect(screen.getByRole('link', { name: 'View action 593' }).getAttribute('href'))
            .toBe('/TBTC/action/593');
        expect(screen.getByRole('link', { name: '840,000' }).getAttribute('href'))
            .toBe('/TBTC/block/840000');
        expect(screen.getByRole('link', { name: 'XCHAIN' }).getAttribute('href'))
            .toBe('/TBTC/token/XCHAIN');
    });

    it('links rows that only carry a transaction hash to the transaction page', () => {
        renderRows(columnsFor('token', 'history'), [{ tx_hash: 'abc/123' }]);

        expect(screen.getByRole('link', { name: 'View transaction' }).getAttribute('href'))
            .toBe('/TBTC/tx/abc%2F123');
    });

    it('does not add a View column to holders', () => {
        expect(columnsFor('token', 'holders').some(({ key }) => key === 'view')).toBe(false);
    });

    it('only names lists present in the token or address column registry', () => {
        const registries = { token: TOKEN_COLUMNS, address: ADDRESS_COLUMNS };

        for (const [subject, lists] of Object.entries(VIEW_LISTS)) {
            for (const list of lists) expect(registries[subject]).toHaveProperty(list);
        }
    });
});
