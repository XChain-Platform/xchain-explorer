// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it, vi } from 'vitest';

import { loadAddressPending } from '../../src/pages/address/loadAddressPending.js';
import { loadPending } from '../../src/pages/mempool/loadPending.js';
import { loadTxState } from '../../src/pages/tx/loadTxState.js';

const HASH = '988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb099a9';

describe('pending-state loaders', () => {
    it.each([1, 50])('uses one read per loader with %i pending rows', async (rowCount) => {
        const pending = { data: Array.from({ length: rowCount }, (_, id) => ({ id })), total: rowCount };
        const state = { tx_hash: HASH, state: 'confirmed_indexing' };
        const read = vi.fn((endpoint) => endpoint === 'txState' ? state : pending);
        const client = { read };

        await expect(loadTxState(client, 'TBTC', HASH)).resolves.toBe(state);
        await expect(loadPending(client, 'TBTC')).resolves.toBe(pending);
        await expect(loadAddressPending(client, 'TBTC', '1watched')).resolves.toBe(pending);

        expect(read.mock.calls).toEqual([
            ['txState', { COIN: 'TBTC', HASH }],
            ['pending', { COIN: 'TBTC' }, { query: { view: 'summary' } }],
            [
                'addressPending',
                { COIN: 'TBTC', ADDRESS: '1watched' },
                { query: { view: 'summary' } },
            ],
        ]);
    });
});
