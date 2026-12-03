// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { viewCell } from '../../src/lists/viewCell.jsx';
import { DataTable } from '../../src/parts/DataTable.jsx';

afterEach(cleanup);

function renderView(row, context = { coin: 'TBTC' }) {
    render(<DataTable columns={[viewCell()]} context={context} rows={[row]} />);
}

describe('view cell', () => {
    it('links an action and includes the chevron icon', () => {
        renderView({ action_index: 593 });

        const link = screen.getByRole('link', { name: 'View action 593' });
        expect(link.getAttribute('href')).toBe('/TBTC/action/593');
        expect(link.querySelector('svg')).not.toBeNull();
    });

    it('keeps action index zero', () => {
        renderView({ action_index: 0 });

        expect(screen.getByRole('link', { name: 'View action 0' }).getAttribute('href'))
            .toBe('/TBTC/action/0');
    });

    it('links a transaction when there is no action index', () => {
        renderView({ tx_hash: 'abc123' });

        expect(screen.getByRole('link', { name: 'View transaction' }).getAttribute('href'))
            .toBe('/TBTC/tx/abc123');
    });

    it('renders no link without an action index or transaction hash', () => {
        renderView({});

        expect(screen.queryByRole('link')).toBeNull();
    });

    it('renders no link without a coin', () => {
        renderView({ action_index: 593 }, {});

        expect(screen.queryByRole('link')).toBeNull();
    });

    it('describes the View column', () => {
        expect(viewCell()).toMatchObject({
            label: 'View',
            key: 'view',
            align: 'right',
            width: '7rem',
        });
    });
});
