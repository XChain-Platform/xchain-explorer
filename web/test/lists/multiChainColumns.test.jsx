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
import { afterEach, describe, expect, it, vi } from 'vitest';

import { blockCell } from '../../src/lists/cells.jsx';
import { multiChainColumns } from '../../src/lists/multiChainColumns.jsx';
import { viewCell } from '../../src/lists/viewCell.jsx';
import { DataTable } from '../../src/parts/DataTable.jsx';

afterEach(cleanup);

const rows = [
    { coin: 'TBTC', block_index: 101, tick: 'BTC-A', tx_hash: 'btc-tx' },
    { coin: 'TDOGE', block_index: 202, tick: 'DOGE-A', tx_hash: 'doge-tx' },
    { coin: 'TLTC', block_index: 303, tick: 'LTC-A', tx_hash: 'ltc-tx' },
];

function linkedColumn(label = 'Token') {
    return {
        key: 'tick',
        label,
        render(row, index, { coin } = {}) {
            return <a href={`/${coin}/token/${row.tick}`}>{row.tick}</a>;
        },
    };
}

describe('multi-chain columns', () => {
    it('uses each row coin for its badge and every link', () => {
        const columns = multiChainColumns([
            blockCell('Block'),
            linkedColumn(),
            viewCell(),
        ]);
        render(<DataTable columns={columns} context={{ coin: 'TBTC' }} rows={rows} />);

        screen.getAllByRole('row').slice(1).forEach((tableRow, index) => {
            const fixture = rows[index];
            const cells = within(tableRow).getAllByRole('cell');
            const badge = within(cells[0]).getByRole('img', { name: fixture.coin });
            const block = within(cells[0]).getByRole('link', { name: String(fixture.block_index) });

            expect(badge.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING)
                .toBeTruthy();
            expect(block.getAttribute('href'))
                .toBe(`/${fixture.coin}/block/${fixture.block_index}`);
            expect(within(cells[1]).getByRole('link').getAttribute('href'))
                .toBe(`/${fixture.coin}/token/${fixture.tick}`);
            expect(within(cells[2]).getByRole('link').getAttribute('href'))
                .toBe(`/${fixture.coin}/tx/${fixture.tx_hash}`);
            expect(within(cells[1]).queryByRole('img')).toBeNull();
            expect(within(cells[2]).queryByRole('img')).toBeNull();
        });
    });

    it('puts the badge in the first column when there is no Block column', () => {
        render(
            <DataTable
                columns={multiChainColumns([linkedColumn('Asset'), viewCell()])}
                rows={[rows[0]]}
            />,
        );

        const cells = screen.getAllByRole('cell');
        expect(within(cells[0]).getByRole('img', { name: 'TBTC' })).toBeTruthy();
        expect(within(cells[1]).queryByRole('img')).toBeNull();
    });

    it('does not mutate its input columns', () => {
        const columns = [blockCell('Block'), linkedColumn(), viewCell()];
        const originals = columns.map((column) => ({ ...column }));
        const wrapped = multiChainColumns(columns);

        expect(columns).toEqual(originals);
        expect(wrapped).not.toBe(columns);
        wrapped.forEach((column, index) => expect(column).not.toBe(columns[index]));
    });

    it('renders a row without a coin exactly as the original column does', () => {
        const content = <strong>unchanged</strong>;
        const renderCell = vi.fn(() => content);
        const column = { key: 'plain', label: 'Plain', render: renderCell };
        const context = { coin: 'TBTC', marker: true };
        const row = { value: 1 };

        const result = multiChainColumns([column])[0].render(row, 4, context);

        expect(result).toBe(content);
        expect(renderCell).toHaveBeenCalledWith(row, 4, context);
    });
});
