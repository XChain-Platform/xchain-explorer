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

const NOW = 1_800_000_000;
const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const HISTORY = Object.freeze({
    TBTC: [
        { action_index: '41', details: { amount: '1' }, timestamp: String(NOW - 2 * MINUTE) },
        { action_index: '588', details: { amount: '2' }, timestamp: String(NOW - 2 * HOUR) },
    ],
    TDOGE: [
        { action_index: '41', details: { amount: '3' }, timestamp: String(NOW - 3 * MINUTE) },
        { action_index: '6916', details: { amount: '4' }, timestamp: String(NOW - MINUTE) },
    ],
    TLTC: [
        { action_index: '82', details: { amount: '5' }, timestamp: String(NOW - 50 * DAY) },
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
    it('sorts across chains by time while keeping equal-index senders chain-local', async () => {
        const result = await loadHome(client(), 'testnet');
        const merged = newestAcross(result.chains.map(({ coin, latest }) => ({
            coin,
            rows: latest,
        })));

        expect(merged.map(({ coin, action_index }) => ({
            coin,
            action_index,
        }))).toEqual([
            { coin: 'TDOGE', action_index: '6916' },
            { coin: 'TBTC', action_index: '41' },
            { coin: 'TDOGE', action_index: '41' },
            { coin: 'TBTC', action_index: '588' },
            { coin: 'TLTC', action_index: '82' },
        ]);
        expect(merged.filter(({ action_index }) => action_index === '41'))
            .toEqual([
                expect.objectContaining({ coin: 'TBTC', source: 'sender-tbtc-41' }),
                expect.objectContaining({ coin: 'TDOGE', source: 'sender-tdoge-41' }),
            ]);
    });

    it('breaks timestamp ties by chain and descending same-chain action index', () => {
        const merged = newestAcross([
            {
                coin: 'TLTC',
                rows: [{ action_index: '9', timestamp: '1000' }],
            },
            {
                coin: 'TBTC',
                rows: [
                    { action_index: '10', timestamp: '1000' },
                    { action_index: '12', timestamp: '1000' },
                ],
            },
            {
                coin: 'TDOGE',
                rows: [{ action_index: '11', timestamp: '1000' }],
            },
        ]);

        expect(merged.map(({ coin, action_index }) => `${coin}:${action_index}`)).toEqual([
            'TBTC:12',
            'TBTC:10',
            'TDOGE:11',
            'TLTC:9',
        ]);
    });
});
