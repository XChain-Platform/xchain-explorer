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
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ListTab } from '../../src/lists/ListTab.jsx';

afterEach(cleanup);

const rows = [
    { block_index: 1 },
    { block_index: 2 },
    { block_index: 3 },
];
const columns = [{ key: 'block_index', label: 'Block' }];
const currentRow = (row, record) => (
    Number(row.block_index) === Number(record?.block_index)
);

function tab(overrides = {}) {
    return {
        key: 'checkpoints',
        label: 'Checkpoints',
        endpoint: 'checkpointsRange',
        unpaged: true,
        currentRow,
        ...overrides,
    };
}

function currentBodyRows() {
    return screen.getAllByRole('row').slice(1).filter(
        (row) => row.getAttribute('aria-current') === 'true',
    );
}

describe('ListTab current row', () => {
    it('marks the matching fetched row', async () => {
        const client = { read: vi.fn().mockResolvedValue(rows) };

        render(
            <ListTab
                client={client}
                columns={columns}
                record={{ block_index: 2 }}
                tab={tab()}
            />,
        );

        await screen.findByText('2');
        const marked = currentBodyRows();
        expect(marked).toHaveLength(1);
        expect(marked[0].textContent).toBe('2');
    });

    it('marks the matching local row without reading', () => {
        const client = { read: vi.fn() };

        render(
            <ListTab
                client={client}
                columns={columns}
                localRows={rows}
                record={{ block_index: 2 }}
                tab={tab()}
            />,
        );

        const marked = currentBodyRows();
        expect(marked).toHaveLength(1);
        expect(marked[0].textContent).toBe('2');
        expect(client.read).not.toHaveBeenCalled();
    });

    it('moves the mark when the record changes', () => {
        const client = { read: vi.fn() };
        const view = render(
            <ListTab
                client={client}
                columns={columns}
                localRows={rows}
                record={{ block_index: 2 }}
                tab={tab()}
            />,
        );

        view.rerender(
            <ListTab
                client={client}
                columns={columns}
                localRows={rows}
                record={{ block_index: 3 }}
                tab={tab()}
            />,
        );

        const marked = currentBodyRows();
        expect(marked).toHaveLength(1);
        expect(marked[0].textContent).toBe('3');
    });

    it('does not mark a row when the tab has no predicate', () => {
        render(
            <ListTab
                columns={columns}
                localRows={rows}
                record={{ block_index: 2 }}
                tab={tab({ currentRow: undefined })}
            />,
        );

        expect(currentBodyRows()).toHaveLength(0);
    });
});
