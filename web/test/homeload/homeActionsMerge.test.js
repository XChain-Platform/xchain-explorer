/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { describe, expect, it } from 'vitest';

import { loadHome, newestAcross } from '../../src/pages/home/loadHome.js';

const HISTORY = Object.freeze({
    TBTC: [
        { action_index: '41', details: { amount: '1' }, timestamp: '900' },
        { action_index: '588', details: { amount: '2' }, timestamp: '100' },
    ],
    TDOGE: [
        { action_index: '41', details: { amount: '3' }, timestamp: '800' },
        { action_index: '6916', details: { amount: '4' }, timestamp: '300' },
    ],
    TLTC: [
        { action_index: '82', details: { amount: '5' }, timestamp: '200' },
    ],
});

const ACTIONS = Object.freeze({
    TBTC: [
        { action_index: '41', source: 'sender-tbtc-41' },
        { action_index: '588', source: 'sender-tbtc-588' },
    ],
    TDOGE: [
        { action_index: '41', source: 'sender-tdoge-41' },
        { action_index: '6916', source: 'sender-tdoge-6916' },
    ],
    TLTC: [
        { action_index: '82', source: 'sender-tltc-82' },
    ],
});

function client() {
    return {
        readNetwork: async () => ({}),
        read: async (resource, params) => {
            if (resource === 'blocks') return { data: [] };
            if (resource === 'history') return { data: HISTORY[params.COIN] };
            if (resource === 'actions') {
                return { data: ACTIONS[params.COIN], total: ACTIONS[params.COIN].length };
            }
            if (resource === 'token') return {};
            throw new Error(`Unexpected resource: ${resource}`);
        },
    };
}

describe('home action merge', () => {
    it('ignores cross-chain indexes and timestamps while keeping equal-index senders', async () => {
        const result = await loadHome(client(), 'testnet');
        const merged = newestAcross(result.chains.map(({ coin, latest }) => ({
            coin,
            rows: latest,
        })));

        expect(merged.slice(0, 3).map(({ coin, action_index }) => ({
            coin,
            action_index,
        }))).toEqual([
            { coin: 'TBTC', action_index: '588' },
            { coin: 'TDOGE', action_index: '6916' },
            { coin: 'TLTC', action_index: '82' },
        ]);
        expect(merged.filter(({ action_index }) => action_index === '41'))
            .toEqual([
                expect.objectContaining({ coin: 'TBTC', source: 'sender-tbtc-41' }),
                expect.objectContaining({ coin: 'TDOGE', source: 'sender-tdoge-41' }),
            ]);
    });
});
