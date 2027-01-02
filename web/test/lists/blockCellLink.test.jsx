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

import { blockCell } from '../../src/lists/cells.jsx';
import { DataTable } from '../../src/parts/DataTable.jsx';

afterEach(cleanup);

function renderBlock({
    column = blockCell('Block'),
    context = {},
    row = { block_index: 164394 },
} = {}) {
    render(<DataTable columns={[column]} context={context} rows={[row]} />);
}

describe('block cell links', () => {
    it('links a block number to its explorer page', () => {
        renderBlock({ context: { coin: 'TBTC' } });

        const link = screen.getByRole('link', { name: '164,394' });
        expect(link.getAttribute('href')).toBe('/TBTC/block/164394');
    });

    it('ignores a legacy base when linking a block', () => {
        renderBlock({ context: { coin: 'TBTC', legacyBase: 'https://legacy.example' } });

        const link = screen.getByRole('link', { name: '164,394' });
        expect(link.getAttribute('href')).toBe('/TBTC/block/164394');
    });

    it('links the configured block key', () => {
        renderBlock({
            column: blockCell('Resume Block', 'resume_block'),
            context: { coin: 'TBTC' },
            row: { resume_block: 164394, block_index: 164390, timestamp: 1700000000 },
        });

        const link = screen.getByRole('link', { name: '164,394' });
        expect(link.getAttribute('href')).toBe('/TBTC/block/164394');
    });

    it('leaves a planned block as text until it must have been mined', () => {
        renderBlock({
            column: blockCell('Resume Block', 'resume_block'),
            context: { coin: 'TBTC' },
            row: { resume_block: 999999, block_index: 164390, timestamp: 1700000000 },
        });

        expect(screen.getByText('999,999')).toBeTruthy();
        expect(screen.queryByRole('link')).toBeNull();
    });

    it('renders an unlinked number without a coin', () => {
        renderBlock();

        const cell = screen.getByRole('cell');
        expect(cell.textContent).toBe('164,394');
        expect(cell.querySelector('a')).toBeNull();
    });

    it('renders a dash for an empty value', () => {
        renderBlock({ context: { coin: 'TBTC' }, row: { block_index: null } });

        const cell = screen.getByRole('cell');
        expect(cell.textContent).toBe('–');
        expect(cell.querySelector('a')).toBeNull();
    });
});
