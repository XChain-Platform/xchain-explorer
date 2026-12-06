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
    actionsLabel,
    formatAverage,
    formatGap,
    latestBlocks,
    loadBlocksLanding,
    syncOf,
} from '../../../src/pages/blocks/blocksLandingData.js';
import {
    blockListBody,
    blockStatsBody,
    statusBody,
} from '../../fixtures/blocksLanding.js';

const COINS = ['TBTC', 'TDOGE', 'TLTC'];
const HEALTHY = statusBody(Object.fromEntries(COINS.map((coin) => [coin, {
    state: 'live',
    decoderLag: 0,
    chainLag: 0,
    halted: false,
}])));

function readers({ rows = 7 } = {}) {
    return {
        readBlocks: vi.fn((coin) => Promise.resolve(blockListBody(coin, { rows }))),
        readStats: vi.fn((coin) => Promise.resolve(blockStatsBody(coin, { avg: 588 }))),
        readStatus: vi.fn(() => Promise.resolve(HEALTHY)),
    };
}

describe('loadBlocksLanding', () => {
    it('reads each three-coin source once and orders chains by base coin', async () => {
        const sources = readers({ rows: 7 });
        const result = await loadBlocksLanding({
            coins: ['TDOGE', 'TLTC', 'TBTC'],
            ...sources,
        });

        expect(sources.readBlocks.mock.calls.map(([coin]) => coin)).toEqual([
            'TDOGE', 'TLTC', 'TBTC',
        ]);
        expect(sources.readStats.mock.calls.map(([coin]) => coin)).toEqual([
            'TDOGE', 'TLTC', 'TBTC',
        ]);
        expect(sources.readStatus).toHaveBeenCalledTimes(1);
        expect(sources.readStatus).toHaveBeenCalledWith('TDOGE');
        expect(result.chains.map(({ coin }) => coin)).toEqual(['TBTC', 'TLTC', 'TDOGE']);
        expect(result.total).toBe(554361);
        expect(result.chains[0]).toMatchObject({
            coin: 'TBTC',
            tip: { block: 165028, time: 1764900000 },
            total: 15329,
            avgSeconds: 588,
            blocksFailed: false,
            statsFailed: false,
        });
        expect(result.chains[0].latest).toHaveLength(6);
    });

    it('reads all three sources once for one coin and accepts a three-row body', async () => {
        const sources = readers({ rows: 3 });
        const result = await loadBlocksLanding({ coins: ['TBTC'], ...sources });

        expect(sources.readBlocks).toHaveBeenCalledTimes(1);
        expect(sources.readStats).toHaveBeenCalledTimes(1);
        expect(sources.readStatus).toHaveBeenCalledTimes(1);
        expect(result.chains[0].latest).toHaveLength(3);
        expect(result.chains[0].latest.map(({ gap }) => gap)).toEqual([588, 588, null]);
    });

    it('isolates block, stats, and status failures', async () => {
        const result = await loadBlocksLanding({
            coins: COINS,
            readBlocks: vi.fn((coin) => {
                if (coin === 'TLTC') throw new Error('blocks failed');
                return blockListBody(coin);
            }),
            readStats: vi.fn((coin) => (
                coin === 'TDOGE'
                    ? Promise.reject(new Error('stats failed'))
                    : blockStatsBody(coin, { avg: 46 })
            )),
            readStatus: vi.fn(() => Promise.reject(new Error('status failed'))),
        });

        expect(result.total).toBe(307515);
        expect(result.chains.find(({ coin }) => coin === 'TLTC')).toMatchObject({
            tip: null,
            total: null,
            latest: [],
            blocksFailed: true,
            statsFailed: false,
        });
        expect(result.chains.find(({ coin }) => coin === 'TDOGE')).toMatchObject({
            avgSeconds: null,
            blocksFailed: false,
            statsFailed: true,
        });
        expect(result.chains.every(({ sync }) => sync.kind === 'unknown')).toBe(true);
    });

    it('resolves with null totals when every read fails', async () => {
        const fail = vi.fn(() => {
            throw new Error('failed');
        });
        const result = await loadBlocksLanding({
            coins: COINS,
            readBlocks: fail,
            readStats: fail,
            readStatus: fail,
        });

        expect(result.total).toBeNull();
        expect(result.chains).toHaveLength(3);
        expect(result.chains.every((chain) => (
            chain.blocksFailed && chain.statsFailed && chain.sync.kind === 'unknown'
        ))).toBe(true);
    });
});

describe('latestBlocks', () => {
    it('uses the seventh row to compute all six displayed gaps', () => {
        const body = blockListBody('TBTC', {
            rows: 7,
            gaps: [63, 96, 1200, 1201, 210, 600],
            actions: [
                { sends: 2, mints: 3, ignored: 0, invalid: '4' },
                {}, {}, {}, {}, {}, {},
            ],
        });
        const latest = latestBlocks(body.data);

        expect(latest.map(({ gap }) => gap)).toEqual([63, 96, 1200, 1201, 210, 600]);
        expect(latest[0].actions).toBe(5);
    });

    it('leaves the sixth gap null when only six rows arrive', () => {
        const latest = latestBlocks(blockListBody('TBTC', { rows: 6, gaps: 60 }).data);
        expect(latest.map(({ gap }) => gap)).toEqual([60, 60, 60, 60, 60, null]);
    });

    it('preserves a negative gap', () => {
        const latest = latestBlocks(blockListBody('TBTC', { rows: 2, gaps: [-96] }).data);
        expect(latest[0].gap).toBe(-96);
    });
});

describe('labels and durations', () => {
    it.each([
        [0, 'empty'],
        [1, '1 action'],
        [1234, '1,234 actions'],
    ])('labels %i actions', (value, expected) => {
        expect(actionsLabel(value)).toBe(expected);
    });

    it.each([
        [63, '+63 s'],
        [-96, 'minus 1.6 min'],
        [1200, '+20 min'],
        [1201, '+20 min'],
        [210, '+3.5 min'],
        [-600, 'minus 10 min'],
        [0, '+0 s'],
        [7200, '+2 h'],
        [null, '–'],
    ])('formats gap %j', (value, expected) => {
        expect(formatGap(value)).toBe(expected);
    });

    it.each([
        [588, '9.8 min'],
        [46, '46 s'],
        [0, '–'],
        [null, '–'],
    ])('formats average %j', (value, expected) => {
        expect(formatAverage(value)).toBe(expected);
    });
});

describe('syncOf', () => {
    it.each([
        [
            { state: 'live', decoderLag: 0, chainLag: 0, halted: false },
            { kind: 'sync', short: 'in sync', pill: 'In sync, waiting for next block', tone: 'success' },
        ],
        [
            { state: 'future_block_wait', decoderLag: 1, chainLag: 0, halted: false },
            { kind: 'sync', short: 'in sync', pill: 'In sync, waiting for next block', tone: 'success' },
        ],
        [
            { state: 'behind', decoderLag: 3, chainLag: null, halted: false },
            { kind: 'behind', short: '3 behind', pill: 'Catching up, 3 blocks behind', tone: 'warning' },
        ],
        [
            { state: 'behind', decoderLag: 1, chainLag: 2, halted: false },
            { kind: 'behind', short: '3 behind', pill: 'Catching up, 3 blocks behind', tone: 'warning' },
        ],
        [
            { state: 'behind', decoderLag: 1, chainLag: null, halted: false },
            { kind: 'behind', short: '1 behind', pill: 'Catching up, 1 block behind', tone: 'warning' },
        ],
        [
            { state: 'behind', decoderLag: 3, chainLag: 2, halted: true },
            { kind: 'paused', short: 'paused', pill: 'Indexing paused', tone: 'warning' },
        ],
    ])('derives sync state from %j', (state, expected) => {
        expect(syncOf(statusBody({ TBTC: state }), 'TBTC')).toEqual(expected);
    });

    it('returns unknown for a missing coin and a null body', () => {
        const unknown = { kind: 'unknown', short: '–', pill: 'Status unknown', tone: null };
        expect(syncOf(statusBody({ TBTC: {} }), 'TLTC')).toEqual(unknown);
        expect(syncOf(null, 'TBTC')).toEqual(unknown);
    });
});
