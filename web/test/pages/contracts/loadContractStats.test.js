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

import { loadContractStats } from '../../../src/pages/contracts/loadContractStats.js';
import { contractStatsBody } from '../../fixtures/contractStats.js';

const COINS = ['TBTC', 'TLTC', 'TDOGE'];
const TIP_TIME = 1764900000;
const DAY = 86400;
const PLAYGROUND_HASH = '2bcdd9d40000000000000000000000000000000000000000000000000005c1ba';
const UNNAMED_HASH = '54a066a1000000000000000000000000000000000000000000000000006d597a';
const POINTS_HASH = 'dbd4f3942543a915bbd47b6baa5aff889e7a195c60b9d462709077c7c11d45f9';
const NFT_LOAN_HASH = '6d7026cd000000000000000000000000000000000000000000000000003bdda9';
const COUNTER_HASH = 'c01dc01d00000000000000000000000000000000000000000000000000000000';

function bodiesWithRows(rows) {
    return new Map(COINS.map((coin) => [coin, contractStatsBody(coin, { rows })]));
}

function expectOneReadPerCoin(readStats) {
    expect(readStats).toHaveBeenCalledTimes(COINS.length);
    for (const coin of COINS) {
        expect(readStats.mock.calls.filter(([calledCoin]) => calledCoin === coin)).toHaveLength(1);
    }
}

function singleCoinView(body, coin) {
    return {
        contracts_total: body.contracts_total,
        valid_total: body.valid_total,
        by_status: body.by_status,
        deployers: body.deployers,
        code_hashes: body.code_hashes,
        deploys: body.deploys,
        features: body.features,
        newest: body.newest.map((row) => ({ ...row, coin })),
        most_used: body.most_used.map((row) => ({ ...row, coin })),
        recent_calls: {
            ...body.recent_calls,
            top: body.recent_calls.top ? { coin, ...body.recent_calls.top } : null,
        },
        templates: body.templates.slice(0, 5).map((row) => ({
            rank: row.rank,
            coins: [coin],
            code_hash: row.code_hash,
            name: row.name,
            deploys: row.deploys,
            cooldown_blocks: row.cooldown_blocks,
        })),
    };
}

describe('contractStatsBody', () => {
    it.each([3, 5])('builds the server shape with lists cut to %i rows', (rows) => {
        for (const coin of COINS) {
            const body = contractStatsBody(coin, { rows });
            expect(Object.keys(body)).toEqual([
                'coin', 'tip', 'window', 'contracts_total', 'valid_total', 'by_status',
                'deployers', 'code_hashes', 'deploys', 'features', 'newest', 'most_used',
                'recent_calls', 'templates',
            ]);
            expect(body.tip.time).toBe(TIP_TIME);
            expect(body.newest.length).toBeLessThanOrEqual(rows);
            expect(body.most_used.length).toBeLessThanOrEqual(rows);
            expect(body.templates.length).toBeLessThanOrEqual(rows);
        }
    });
});

describe('loadContractStats', () => {
    it.each([
        { rows: 3, coin: null },
        { rows: 5, coin: null },
        { rows: 3, coin: 'TDOGE' },
        { rows: 5, coin: 'TDOGE' },
    ])('reads every chain once with rows $rows and coin $coin', async ({ rows, coin }) => {
        const bodies = bodiesWithRows(rows);
        const readStats = vi.fn((readCoin) => bodies.get(readCoin));

        await loadContractStats({ network: 'testnet', coin, readStats });

        expectOneReadPerCoin(readStats);
    });

    it('keeps chain view figures while counting the whole network', async () => {
        const bodies = bodiesWithRows(5);
        const readStats = vi.fn((coin) => bodies.get(coin));

        const result = await loadContractStats({
            network: 'testnet',
            coin: 'TDOGE',
            readStats,
        });

        expectOneReadPerCoin(readStats);
        expect(result).toEqual({
            network: 'testnet',
            coins: ['TDOGE'],
            failed: [],
            counts: { TBTC: 18, TLTC: 3, TDOGE: 20 },
            network_total: 41,
            view: singleCoinView(bodies.get('TDOGE'), 'TDOGE'),
        });
    });

    it('merges the network sums, rankings, statuses, and templates', async () => {
        const bodies = bodiesWithRows(5);

        const result = await loadContractStats({
            network: 'testnet',
            readStats: (coin) => bodies.get(coin),
        });

        expect(result.network).toBe('testnet');
        expect(result.coins).toEqual(COINS);
        expect(result.failed).toEqual([]);
        expect(result.counts).toEqual({ TBTC: 18, TLTC: 3, TDOGE: 20 });
        expect(result.network_total).toBe(41);
        expect(result.view).toMatchObject({
            contracts_total: 41,
            valid_total: 31,
            deployers: 10,
            code_hashes: 30,
            deploys: { d7: 0, d30: 2, newest_time: TIP_TIME - (10 * DAY) },
            features: { cooldown: 7, owner_withdraw: 17, stake_rows: 6 },
            recent_calls: {
                calls: 6,
                contracts: 1,
                top: { coin: 'TDOGE', contract_index: 6441, name: 'QAEdge', calls: 6 },
            },
        });
        expect(result.view.by_status).toEqual([
            { status: 'valid', count: 31 },
            { status: 'invalid: insufficient fee (native coin output required)', count: 6 },
            { status: 'invalid: CODE_HASH (no chunks)', count: 1 },
            { status: 'invalid: CONTRACT_MANIFEST (meta required)', count: 1 },
            { status: 'invalid: insufficient funds (GAS)', count: 1 },
            { status: 'pending: CODE_HASH (awaiting chunks)', count: 1 },
        ]);
        expect(result.view.most_used[0]).toMatchObject({
            rank: 1,
            coin: 'TBTC',
            contract_index: 215,
            name: null,
            calls: 36,
        });
        expect(result.view.templates).toEqual([
            {
                rank: 1,
                coins: ['TBTC', 'TDOGE'],
                code_hash: PLAYGROUND_HASH,
                name: 'Playground Log',
                deploys: 5,
                cooldown_blocks: null,
            },
            {
                rank: 2,
                coins: ['TDOGE'],
                code_hash: UNNAMED_HASH,
                name: null,
                deploys: 4,
                cooldown_blocks: 6,
            },
            {
                rank: 3,
                coins: ['TLTC'],
                code_hash: COUNTER_HASH,
                name: 'Counter',
                deploys: 2,
                cooldown_blocks: null,
            },
            {
                rank: 4,
                coins: ['TDOGE'],
                code_hash: POINTS_HASH,
                name: 'PointsVault',
                deploys: 2,
                cooldown_blocks: null,
            },
            {
                rank: 5,
                coins: ['TDOGE'],
                code_hash: NFT_LOAN_HASH,
                name: 'XChain NFT Loan',
                deploys: 2,
                cooldown_blocks: null,
            },
        ]);
        expect(result.view.newest.map(({ rank }) => rank)).toEqual([1, 2, 3, 4, 5]);
        expect(result.view.most_used.map(({ rank }) => rank)).toEqual([1, 2, 3, 4, 5]);
    });

    it('records one failed read and totals only answered counts', async () => {
        const bodies = bodiesWithRows(5);

        const result = await loadContractStats({
            network: 'testnet',
            readStats: (coin) => {
                if (coin === 'TLTC') throw new Error('unavailable');
                return bodies.get(coin);
            },
        });

        expect(result.failed).toEqual(['TLTC']);
        expect(result.counts).toEqual({ TBTC: 18, TLTC: null, TDOGE: 20 });
        expect(result.network_total).toBe(38);
        expect(result.view.contracts_total).toBe(38);
        expect(result.view.newest.every(({ coin }) => coin !== 'TLTC')).toBe(true);
    });

    it('returns a null view when the selected chain fails but retains other counts', async () => {
        const bodies = bodiesWithRows(5);

        const result = await loadContractStats({
            network: 'testnet',
            coin: 'TDOGE',
            readStats: (coin) => (
                coin === 'TDOGE'
                    ? Promise.reject(new Error('unavailable'))
                    : bodies.get(coin)
            ),
        });

        expect(result.coins).toEqual(['TDOGE']);
        expect(result.failed).toEqual(['TDOGE']);
        expect(result.counts).toEqual({ TBTC: 18, TLTC: 3, TDOGE: null });
        expect(result.network_total).toBe(21);
        expect(result.view).toBeNull();
    });

    it('resolves with null totals and view when every read fails', async () => {
        const readStats = vi.fn((coin) => Promise.reject(new Error(`${coin} unavailable`)));

        const result = await loadContractStats({ network: 'testnet', readStats });

        expectOneReadPerCoin(readStats);
        expect(result).toEqual({
            network: 'testnet',
            coins: COINS,
            failed: COINS,
            counts: { TBTC: null, TLTC: null, TDOGE: null },
            network_total: null,
            view: null,
        });
    });

    it('uses view order and chain rank for ties and puts null newest times last', async () => {
        const bodies = bodiesWithRows(3);
        for (const coin of COINS) {
            const [newest] = bodies.get(coin).newest;
            bodies.get(coin).newest = [{ ...newest, block_time: 100 }];
            const mostUsed = bodies.get(coin).most_used[0];
            bodies.get(coin).most_used = mostUsed ? [{ ...mostUsed, calls: 12 }] : [];
        }
        bodies.get('TBTC').newest.push({
            ...bodies.get('TBTC').newest[0],
            rank: 2,
            contract_index: 210,
            block_time: null,
        });
        bodies.get('TBTC').recent_calls.top = { contract_index: 1, name: 'First', calls: 6 };

        const result = await loadContractStats({
            network: 'testnet',
            readStats: (coin) => bodies.get(coin),
        });

        expect(result.view.newest.slice(0, 3).map(({ coin }) => coin)).toEqual(COINS);
        expect(result.view.newest.at(-1)).toMatchObject({ coin: 'TBTC', block_time: null });
        expect(result.view.most_used.slice(0, 2).map(({ coin }) => coin)).toEqual(['TBTC', 'TDOGE']);
        expect(result.view.recent_calls.top).toEqual({
            coin: 'TBTC',
            contract_index: 1,
            name: 'First',
            calls: 6,
        });
    });
});
