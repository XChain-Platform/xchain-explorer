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

describe('block links', () => {
    it('always renders a block number as a link', () => {
        const link = blockCell('Block').render({ block_index: 164394 }, 0, { coin: 'TBTC' });

        expect(link.type).toBe('a');
        expect(link.props.children).toBe('164,394');
        expect(link.props.href).toBe('/TBTC/block/164394');
    });

    it('links a formatted block number without a legacy base', () => {
        render(
            <DataTable
                columns={[blockCell('Block')]}
                context={{ coin: 'TBTC' }}
                rows={[{ block_index: 164394 }]}
            />,
        );

        const link = screen.getByRole('link', { name: '164,394' });
        expect(link.getAttribute('href')).toBe('/TBTC/block/164394');
    });
});
