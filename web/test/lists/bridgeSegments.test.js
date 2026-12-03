// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';

import { bridgeCoin, bridgeSegments } from '../../src/lists/bridgeSegments.js';

describe('bridge segments', () => {
    it('maps a bridge row to chain-specific address segments without changing it', () => {
        const row = {
            amount: '1',
            tick: 'XCHAIN',
            src_chain: 'DOGE',
            src_address: 'nSource',
            dest_chain: 'BTC',
            dest_address: 'tb1qdest',
        };
        const startingRow = structuredClone(row);

        expect(bridgeSegments(row, 'TBTC')).toEqual([
            { amount: '1', tick: 'XCHAIN' },
            { text: ' from DOGE ' },
            { address: 'nSource', coin: 'TDOGE' },
            { text: ' to BTC ' },
            { address: 'tb1qdest', coin: 'TBTC' },
        ]);
        expect(row).toEqual(startingRow);
    });

    it('finds the bridge coin in the source coin network', () => {
        expect(bridgeCoin('TBTC', 'LTC')).toBe('TLTC');
        expect(bridgeCoin('RBTC', 'DOGE')).toBe('RDOGE');
        expect(bridgeCoin('NOPE', 'BTC')).toBeNull();
    });
});
