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

import { actionRef, amountWithToken } from '../../src/lists/pairValues.js';

describe('paired list values', () => {
    it('formats amounts with their preferred available token without changing the row', () => {
        const row = {
            give_amount: '1500.50000000',
            give_tick: 'XCHAIN',
            get_amount: '0.001',
            get_tick: null,
            get_coin: 'BTC',
        };
        const startingRow = structuredClone(row);

        expect(amountWithToken(row, 'give_amount', 'give_tick', 'give_coin')).toBe('1,500.5 XCHAIN');
        expect(amountWithToken(row, 'get_amount', 'get_tick', 'get_coin')).toBe('0.001 BTC');
        expect(amountWithToken({ ...row, get_coin: null }, 'get_amount', 'get_tick', 'get_coin'))
            .toBe('0.001');
        expect(amountWithToken({ ...row, give_amount: null }, 'give_amount', 'give_tick', 'give_coin'))
            .toBeNull();
        expect(amountWithToken({ ...row, give_amount: '' }, 'give_amount', 'give_tick', 'give_coin'))
            .toBeNull();
        expect(row).toEqual(startingRow);
    });

    it('joins coin and action index while preserving a zero index', () => {
        const row = {
            coin1: 'BTC',
            coin1_action_index: 12,
            coin2: 'DOGE',
            coin2_action_index: 0,
        };

        expect(actionRef(row, 'coin1', 'coin1_action_index')).toBe('BTC:12');
        expect(actionRef(row, 'coin2', 'coin2_action_index')).toBe('DOGE:0');
        expect(actionRef({ ...row, coin1: null }, 'coin1', 'coin1_action_index')).toBeNull();
        expect(actionRef({ ...row, coin1_action_index: undefined }, 'coin1', 'coin1_action_index'))
            .toBeNull();
    });
});
