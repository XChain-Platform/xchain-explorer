// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';

import {
    pairCrossChainMatches,
    tradeRows,
} from '../../src/pages/market/marketTabRows.js';

describe('tradeRows', () => {
    it('adds the display side and exact total to buy and sell rows', () => {
        const rows = tradeRows([
            { type: 'buy', price: '0.00002', amount: '1', trade_id: 'buy-1' },
            { type: 'sell', price: '12.50', amount: '4.00', trade_id: 'sell-1' },
        ]);

        expect(rows).toEqual([
            {
                type: 'buy',
                price: '0.00002',
                amount: '1',
                trade_id: 'buy-1',
                side: 'Buy',
                total: '0.00002',
            },
            {
                type: 'sell',
                price: '12.50',
                amount: '4.00',
                trade_id: 'sell-1',
                side: 'Sell',
                total: '50',
            },
        ]);
    });

    it('does not pass decimal multiplication through floating point', () => {
        expect(tradeRows([{ type: 'buy', price: '0.1', amount: '0.2' }])[0].total)
            .toBe('0.02');
    });

    it('keeps all significant digits for large values with eight decimals', () => {
        const [row] = tradeRows([{
            type: 'sell',
            price: '12345678901234567890.12345678',
            amount: '87654321098765432109.87654321',
        }]);

        expect(row.total)
            .toBe('1082152102591068421507392162473403443334.8574911222374638');
    });

    it('uses a null total when price is missing', () => {
        expect(tradeRows([{ type: 'auction', amount: '3' }])).toEqual([
            { type: 'auction', amount: '3', side: 'auction', total: null },
        ]);
    });
});

describe('pairCrossChainMatches', () => {
    it('keeps only the requested pair in either direction and original order', () => {
        const forward = { id: 2, a_tick: 'XCHAIN', b_tick: 'BTC' };
        const reverse = { id: 4, a_tick: 'BTC', b_tick: 'XCHAIN' };
        const rows = [
            { id: 1, a_tick: 'XCHAIN', b_tick: 'DOGE' },
            forward,
            { id: 3, a_tick: 'BTC', b_tick: 'DOGE' },
            reverse,
            { id: 5, a_tick: 'TXCHAIN', b_tick: 'BTC' },
        ];

        expect(pairCrossChainMatches(rows, 'XCHAIN', 'BTC')).toEqual([forward, reverse]);
    });
});
