// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataTable } from '../../src/parts/DataTable.jsx';

const columns = [{ key: 'block_index', label: 'Block' }];
const rows = [
    { block_index: 1 },
    { block_index: 2 },
    { block_index: 3 },
];

afterEach(cleanup);

describe('DataTable current row', () => {
    it('marks only the matching body row and passes each row index and context', () => {
        const context = { block: 2 };
        const currentRow = vi.fn(
            (row, index, tableContext) => row.block_index === tableContext.block,
        );
        const view = render(
            <DataTable
                columns={columns}
                rows={rows}
                currentRow={currentRow}
                context={context}
            />,
        );
        const bodyRows = view.getAllByRole('row').slice(1);
        const markedRows = bodyRows.filter(
            (row) => row.getAttribute('aria-current') === 'true',
        );

        expect(markedRows).toHaveLength(1);
        expect(markedRows[0]).toBe(bodyRows[1]);
        expect(markedRows[0].className).toMatch(/current/);
        expect(bodyRows[0].getAttribute('aria-current')).toBeNull();
        expect(bodyRows[0].className).toBe('');
        expect(bodyRows[2].getAttribute('aria-current')).toBeNull();
        expect(bodyRows[2].className).toBe('');
        expect(currentRow).toHaveBeenCalledTimes(3);
        rows.forEach((row, index) => {
            expect(currentRow).toHaveBeenNthCalledWith(index + 1, row, index, context);
        });
    });

    it('does not mark any row when currentRow is absent', () => {
        const view = render(<DataTable columns={columns} rows={rows} />);
        const bodyRows = view.getAllByRole('row').slice(1);

        expect(view.container.querySelector('tbody [aria-current]')).toBeNull();
        expect(bodyRows.every((row) => row.className === '')).toBe(true);
    });
});
