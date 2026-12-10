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

import {
    loadExecutionsLanding,
    mergeExecutionsLanding,
    STATUS_SEGMENTS,
} from '../../../src/pages/executions/executionsLandingData.js';
import { EXECUTION_STATS } from '../../fixtures/executionStats.js';

const TESTNET_COINS = ['TBTC', 'TDOGE', 'TLTC'];

function stubClient(overrides = {}) {
    return {
        read: vi.fn((resource, { COIN }) => {
            if (Object.hasOwn(overrides, COIN)) {
                const override = overrides[COIN];
                if (override instanceof Error) return Promise.reject(override);
                return override;
            }
            return EXECUTION_STATS[COIN];
        }),
    };
}

function expectEveryTestnetRead(client) {
    expect(client.read).toHaveBeenCalledTimes(3);
    for (const coin of TESTNET_COINS) {
        expect(client.read).toHaveBeenCalledWith('executionStats', { COIN: coin });
        expect(client.read.mock.calls.filter(([, params]) => params.COIN === coin)).toHaveLength(1);
    }
}

function readsFrom(statsByCoin = EXECUTION_STATS) {
    return TESTNET_COINS.map((coin) => ({ coin, stats: statsByCoin[coin] ?? null }));
}

describe('loadExecutionsLanding', () => {
    it('reads every network coin on a chain view and scopes tiles to the chain', async () => {
        const client = stubClient();
        const result = await loadExecutionsLanding({
            client,
            network: 'testnet',
            coin: 'TDOGE',
            coins: ['TDOGE'],
        });

        expectEveryTestnetRead(client);
        expect(result.chains).toEqual([
            { coin: 'TBTC', label: 'Bitcoin', total: 103 },
            { coin: 'TLTC', label: 'Litecoin', total: 7 },
            { coin: 'TDOGE', label: 'Dogecoin', total: 75 },
        ]);
        expect(result.total).toEqual({ value: 75, networkTotal: 185, networkLabel: 'testnet' });
        expect(result.status.rate).toBe(80);
        expect(result.gas.total).toBe('3395744');
        expect(result.methods.constructorCalls).toBe(20);
    });

    it('reads every network coin and sums every section on a network view', async () => {
        const client = stubClient();
        const result = await loadExecutionsLanding({
            client,
            network: 'testnet',
            coin: null,
            coins: TESTNET_COINS,
        });

        expectEveryTestnetRead(client);
        expect(result.total).toEqual({ value: 185, networkTotal: 185, networkLabel: 'testnet' });
        expect(result.recent).toEqual({ h24: 5, d30: 57, newestTime: 1796518000 });
        expect(result.status).toMatchObject({ total: 185, valid: 151, rate: 82 });
        expect(result.gas).toMatchObject({ total: '6017349', callers: 17 });
        expect(result.gas.largest).toEqual({
            gasUsed: '1000000',
            method: 'spin',
            contractIndex: 6441,
            contractName: 'QAEdge',
            coin: 'TDOGE',
            chainLabel: 'Dogecoin',
        });
        expect(result.methods.constructorCalls).toBe(41);
    });

    it('keeps answered chain sections when another chain rejects', async () => {
        const client = stubClient({ TLTC: new Error('unavailable') });
        const result = await loadExecutionsLanding({
            client,
            network: 'testnet',
            coin: 'TDOGE',
            coins: ['TDOGE'],
        });

        expectEveryTestnetRead(client);
        expect(result.unavailable).toEqual(['Litecoin']);
        expect(result.chains[1]).toEqual({ coin: 'TLTC', label: 'Litecoin', total: null });
        expect(result.total).toEqual({ value: 75, networkTotal: 178, networkLabel: 'testnet' });
        expect(result.recent).not.toBeNull();
        expect(result.status.rate).toBe(80);
        expect(result.gas.total).toBe('3395744');
        expect(result.methods.rows).toHaveLength(8);
    });
});

describe('mergeExecutionsLanding', () => {
    it('defines the specified status segment order and CSS colors', () => {
        expect(STATUS_SEGMENTS).toEqual([
            { key: 'valid', label: 'Valid', color: 'var(--xc-success)' },
            { key: 'reverted', label: 'Reverted', color: 'var(--xc-warning)' },
            { key: 'invalid', label: 'Invalid', color: 'var(--xc-danger-fg)' },
            { key: 'failed', label: 'Failed', color: 'var(--xc-danger)' },
            { key: 'out_of_resource', label: 'Out of resource', color: 'var(--xc-info)' },
            { key: 'other', label: 'Other', color: 'var(--xc-text-muted)' },
        ]);
    });

    it('returns a null rate when the status total is zero', () => {
        const empty = structuredClone(EXECUTION_STATS.TDOGE);
        empty.total = 0;
        empty.by_status = Object.fromEntries(STATUS_SEGMENTS.map(({ key }) => [key, 0]));

        const result = mergeExecutionsLanding({
            network: 'testnet',
            coin: 'TDOGE',
            coins: ['TDOGE'],
            reads: readsFrom({ ...EXECUTION_STATS, TDOGE: empty }),
        });

        expect(result.status).toMatchObject({ total: 0, valid: 0, rate: null });
    });

    it('keeps gas sums and comparisons exact above the safe integer limit', () => {
        const tbtc = structuredClone(EXECUTION_STATS.TBTC);
        const tltc = structuredClone(EXECUTION_STATS.TLTC);
        const tdoge = structuredClone(EXECUTION_STATS.TDOGE);
        tbtc.gas.total = '9007199254740993';
        tltc.gas.total = '9007199254740995';
        tdoge.gas.total = '7';
        tbtc.gas.largest.gas_used = '9007199254740993';
        tltc.gas.largest.gas_used = '9007199254740995';

        const result = mergeExecutionsLanding({
            network: 'testnet',
            coin: null,
            coins: TESTNET_COINS,
            reads: readsFrom({ TBTC: tbtc, TLTC: tltc, TDOGE: tdoge }),
        });

        expect(result.gas.total).toBe('18014398509481995');
        expect(result.gas.largest).toMatchObject({ gasUsed: '9007199254740995', coin: 'TLTC' });
    });

    it('merges method names with a Map, sorts all tie breakers, and keeps eight', () => {
        const tbtc = structuredClone(EXECUTION_STATS.TBTC);
        const tltc = structuredClone(EXECUTION_STATS.TLTC);
        const tdoge = structuredClone(EXECUTION_STATS.TDOGE);
        tbtc.constructor_calls = 2;
        tltc.constructor_calls = 3;
        tdoge.constructor_calls = 5;
        tbtc.methods = [
            { method: 'shared', count: 4, last_index: 10 },
            { method: 'toString', count: 2, last_index: 11 },
            { method: 'alpha', count: 3, last_index: 20 },
            { method: 'bravo', count: 3, last_index: 30 },
            { method: 'charlie', count: 2, last_index: 50 },
        ];
        tltc.methods = [
            { method: 'shared', count: 3, last_index: 40 },
            { method: 'toString', count: 3, last_index: 41 },
            { method: 'delta', count: 2, last_index: 50 },
        ];
        tdoge.methods = [
            { method: 'echo', count: 2, last_index: 50 },
            { method: 'foxtrot', count: 1, last_index: 60 },
            { method: 'golf', count: 1, last_index: 59 },
            { method: 'hotel', count: 1, last_index: 58 },
        ];

        const result = mergeExecutionsLanding({
            network: 'testnet',
            coin: null,
            coins: TESTNET_COINS,
            reads: readsFrom({ TBTC: tbtc, TLTC: tltc, TDOGE: tdoge }),
        });

        expect(result.methods.rows).toEqual([
            { rank: 1, method: 'shared', count: 7 },
            { rank: 2, method: 'toString', count: 5 },
            { rank: 3, method: 'bravo', count: 3 },
            { rank: 4, method: 'alpha', count: 3 },
            { rank: 5, method: 'charlie', count: 2 },
            { rank: 6, method: 'delta', count: 2 },
            { rank: 7, method: 'echo', count: 2 },
            { rank: 8, method: 'foxtrot', count: 1 },
        ]);
        expect(result.methods.constructorCalls).toBe(10);
    });

    it('nulls scope sections when no scope read answered but keeps network totals', () => {
        const result = mergeExecutionsLanding({
            network: 'testnet',
            coin: 'TLTC',
            coins: ['TLTC'],
            reads: readsFrom({ TBTC: EXECUTION_STATS.TBTC, TDOGE: EXECUTION_STATS.TDOGE }),
        });

        expect(result.total).toEqual({ value: null, networkTotal: 178, networkLabel: 'testnet' });
        expect(result.recent).toBeNull();
        expect(result.status).toBeNull();
        expect(result.gas).toBeNull();
        expect(result.methods).toBeNull();
    });
});
