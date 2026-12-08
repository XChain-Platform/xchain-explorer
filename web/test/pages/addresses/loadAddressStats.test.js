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

import { loadAddressStats } from '../../../src/pages/addresses/loadAddressStats.js';
import { addressStatsBody, richListBody } from '../../fixtures/addressStats.js';

const COINS = ['TBTC', 'TDOGE', 'TLTC'];
const ORDERED_COINS = ['TBTC', 'TLTC', 'TDOGE'];

function statsBodies(newest) {
    return new Map(COINS.map((coin) => [coin, addressStatsBody(coin, { newest })]));
}

function expectOneStatsReadPerCoin(readStats) {
    expect(readStats).toHaveBeenCalledTimes(COINS.length);
    for (const coin of COINS) {
        expect(readStats.mock.calls.filter(([calledCoin]) => calledCoin === coin)).toHaveLength(1);
    }
}

describe('loadAddressStats', () => {
    it.each([3, 6])('reads each network source once with %i newest rows', async (newest) => {
        const bodies = statsBodies(newest);
        const readStats = vi.fn((coin) => bodies.get(coin));
        const readHolders = vi.fn(() => richListBody('TBTC'));

        const result = await loadAddressStats({
            network: 'testnet',
            coins: COINS,
            readStats,
            readHolders,
        });

        expectOneStatsReadPerCoin(readStats);
        expect(readHolders).toHaveBeenCalledOnce();
        expect(readHolders).toHaveBeenCalledWith('TBTC');
        expect(result.coins).toEqual(ORDERED_COINS);
        expect(result.used_total).toBe(97);
        expect(result.registered_total).toBe(1);
        expect(result.first_action_time).toBe(1756000000);
        expect(result.active).toEqual({ h24: 6, d7: 16, d30: 21, d90: 86 });
        expect(result.chains.map(({ coin }) => coin)).toEqual(ORDERED_COINS);
        expect(result.holders).toEqual({
            coin: 'TBTC',
            tick: 'XCHAIN',
            status: 'ok',
            holder_count: 54,
            rows: richListBody('TBTC').holders,
        });
    });

    it('reads only TDOGE stats and holders on the TDOGE chain view', async () => {
        const readStats = vi.fn(() => addressStatsBody('TDOGE'));
        const readHolders = vi.fn(() => richListBody('TDOGE', 7));

        const result = await loadAddressStats({
            network: 'testnet',
            coin: 'TDOGE',
            coins: COINS,
            readStats,
            readHolders,
        });

        expect(readStats).toHaveBeenCalledOnce();
        expect(readStats).toHaveBeenCalledWith('TDOGE');
        expect(readHolders).toHaveBeenCalledOnce();
        expect(readHolders).toHaveBeenCalledWith('TDOGE');
        expect(result.coins).toEqual(['TDOGE']);
        expect(result.holders.coin).toBe('TDOGE');
        expect(result.holders.rows).toHaveLength(5);
    });

    it('sorts newest rows, breaks ties by coin order and source rank, cuts, and re-ranks', async () => {
        const bodies = statsBodies(3);
        bodies.get('TBTC').newest[0].first_time = 500;
        bodies.get('TBTC').newest[1].first_time = 500;
        bodies.get('TBTC').newest[2].first_time = null;
        const [tbtcRankOne, tbtcRankTwo] = bodies.get('TBTC').newest;
        bodies.get('TBTC').newest.splice(0, 2, tbtcRankTwo, tbtcRankOne);
        bodies.get('TLTC').newest[0].first_time = 500;
        bodies.get('TLTC').newest[1].first_time = 300;
        bodies.get('TLTC').newest[2].first_time = 200;
        bodies.get('TDOGE').newest[0].first_time = 500;
        bodies.get('TDOGE').newest[1].first_time = 300;
        bodies.get('TDOGE').newest[2].first_time = 100;

        const result = await loadAddressStats({
            network: 'testnet',
            coins: COINS,
            readStats: (coin) => bodies.get(coin),
            readHolders: () => richListBody('TBTC'),
        });

        expect(result.newest.map(({ coin, address, first_time }) => ({
            coin,
            address,
            first_time,
        }))).toEqual([
            {
                coin: 'TBTC',
                address: 'mk39J5Pt7sQ2xT9uVbN4cR8dYvy1aUjJ4',
                first_time: 500,
            },
            { coin: 'TBTC', address: 'tbtc-address-2', first_time: 500 },
            { coin: 'TLTC', address: 'tltc-address-1', first_time: 500 },
            { coin: 'TDOGE', address: 'tdoge-address-1', first_time: 500 },
            { coin: 'TLTC', address: 'tltc-address-2', first_time: 300 },
            { coin: 'TDOGE', address: 'tdoge-address-2', first_time: 300 },
        ]);
        expect(result.newest.map(({ rank }) => rank)).toEqual([1, 2, 3, 4, 5, 6]);
    });

    it('keeps successful stats and marks one failed chain', async () => {
        const result = await loadAddressStats({
            network: 'testnet',
            coins: COINS,
            readStats: (coin) => {
                if (coin === 'TLTC') throw new Error('unavailable');
                return addressStatsBody(coin);
            },
            readHolders: () => richListBody('TBTC'),
        });

        expect(result.failed).toEqual(['TLTC']);
        expect(result.used_total).toBe(91);
        expect(result.registered_total).toBe(0);
        expect(result.active).toEqual({ h24: 6, d7: 16, d30: 21, d90: 82 });
        expect(result.chains[1]).toEqual({
            coin: 'TLTC',
            failed: true,
            used_total: null,
            active: null,
            last_action_time: null,
        });
    });

    it('returns null aggregates and every failure when all stats reads fail', async () => {
        const result = await loadAddressStats({
            network: 'testnet',
            coins: COINS,
            readStats: (coin) => Promise.reject(new Error(`${coin} unavailable`)),
            readHolders: () => richListBody('TBTC'),
        });

        expect(result.failed).toEqual(ORDERED_COINS);
        expect(result.used_total).toBeNull();
        expect(result.registered_total).toBeNull();
        expect(result.first_action_time).toBeNull();
        expect(result.active).toEqual({ h24: null, d7: null, d30: null, d90: null });
        expect(result.newest).toEqual([]);
        expect(result.chains.every(({ failed }) => failed)).toBe(true);
    });

    it('returns a counting payload with null aggregates without throwing', async () => {
        const counting = ['address'];
        const result = await loadAddressStats({
            network: 'testnet',
            coin: 'TBTC',
            readStats: () => ({
                ...addressStatsBody('TBTC'),
                counting,
                active: null,
                used_total: null,
                registered_total: null,
                newest: null,
            }),
            readHolders: () => richListBody('TBTC'),
        });

        expect(result.counting).toEqual(counting);
        expect(result.used_total).toBeNull();
        expect(result.registered_total).toBeNull();
        expect(result.active).toEqual({ h24: null, d7: null, d30: null, d90: null });
        expect(result.newest).toEqual([]);
    });

    it.each([
        [404, 'missing'],
        [500, 'failed'],
    ])('contains a holders %i response as %s', async (status, expectedStatus) => {
        const error = Object.assign(new Error('holder read failed'), { status });
        const result = await loadAddressStats({
            network: 'testnet',
            coins: COINS,
            readStats: (coin) => addressStatsBody(coin),
            readHolders: () => Promise.reject(error),
        });

        expect(result.holders).toEqual({
            coin: 'TBTC',
            tick: 'XCHAIN',
            status: expectedStatus,
            holder_count: null,
            rows: [],
        });
    });

    it('contains synchronous stats and holders failures without rejecting', async () => {
        const result = await loadAddressStats({
            network: 'testnet',
            coins: ['TBTC'],
            readStats: () => {
                throw new Error('stats failed');
            },
            readHolders: () => {
                throw Object.assign(new Error('holders absent'), { status: 404 });
            },
        });

        expect(result.failed).toEqual(['TBTC']);
        expect(result.holders.status).toBe('missing');
    });
});
