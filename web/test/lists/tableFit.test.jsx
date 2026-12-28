// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { cleanup, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { actionCell, addressCell, blockCell, sendDestinationCell } from '../../src/lists/cells.jsx';
import { DataTable } from '../../src/parts/DataTable.jsx';

afterEach(cleanup);

describe('data table fit', () => {
    it('fixes table layout with a col for each configured width', () => {
        const view = render(
            <DataTable
                columns={[blockCell('Block'), addressCell('Address', 'address')]}
                rows={[]}
            />,
        );

        const table = view.getByRole('table');
        const columns = table.querySelectorAll('colgroup col');
        expect(columns).toHaveLength(2);
        expect(columns[0].style.width).toBe('7rem');
        expect(columns[1].getAttribute('style')).toBeNull();
    });

    it('gives action columns room for the longest action name', () => {
        const view = render(<DataTable columns={[actionCell('Action')]} rows={[]} />);

        const column = view.getByRole('table').querySelector('colgroup col');
        expect(column.style.width).toBe('13rem');
    });

    it('renders a fitted address inside its full-value link', () => {
        const address = 'tb1qabcdefghijklmnopqrstuvwx12345678';
        const view = render(
            <DataTable
                columns={[addressCell('Address', 'address')]}
                context={{ coin: 'TBTC' }}
                rows={[{ address }]}
            />,
        );

        const link = view.getByRole('link', { name: address });
        expect(link.getAttribute('href')).toBe(`/TBTC/address/${address}`);
        expect(link.getAttribute('title')).toBe(address);
        expect(link.textContent).toBe('tb1qab…345678');
        expect(within(link).getByLabelText(address).parentElement.style.display).toBe('block');
    });

    it('keeps a recipient bubble in one destination cell at phone width', () => {
        window.innerWidth = 320;
        const view = render(
            <DataTable
                columns={[sendDestinationCell()]}
                context={{ coin: 'TBTC' }}
                rows={[{ action_index: '7', _send_recipient_count: 170 }]}
            />,
        );

        const link = view.getByRole('link', { name: '170 recipients' });
        expect(link.getAttribute('href')).toBe('/TBTC/action/7');
        expect(link.closest('td').childElementCount).toBe(1);
        expect(link.closest('td').className).not.toContain('details');
    });

    it('does not use fixed-length short formatting for table addresses', async () => {
        const [cells, tokenColumns] = await Promise.all([
            readFile(resolve(process.cwd(), 'web/src/lists/cells.jsx'), 'utf8'),
            readFile(resolve(process.cwd(), 'web/src/lists/tokenColumns.js'), 'utf8'),
        ]);

        expect(cells).not.toContain('short(');
        expect(tokenColumns).not.toContain('short(');
    });
});
