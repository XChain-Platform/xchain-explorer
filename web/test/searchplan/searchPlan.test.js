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
    bestMatchTokens,
    SEARCH_TYPES,
    searchMatches,
    singleMatch,
    typedSearchReads,
} from '../../src/shell/searchPlan.js';

describe('search read plan', () => {
    it('plans token reads for chains with non-zero token totals', () => {
        const results = [
            { coin: 'TBTC', ok: true, data: { totals: { tokens: 1 } } },
            { coin: 'TDOGE', ok: true, data: { totals: { tokens: 2 } } },
            { coin: 'TLTC', ok: true, data: { totals: { tokens: 0 } } },
        ];

        expect(typedSearchReads(results)).toEqual([
            { coin: 'TBTC', type: 'token' },
            { coin: 'TDOGE', type: 'token' },
        ]);
    });

    it('plans every search type in chain order then type order', () => {
        const types = ['address', 'broadcast', 'contract', 'token', 'transaction'];
        const totals = {
            addresses: 1,
            broadcasts: 1,
            contracts: 1,
            tokens: 1,
            transactions: 1,
        };
        const results = ['TBTC', 'TDOGE', 'TLTC'].map((coin) => ({
            coin,
            ok: true,
            data: { totals },
        }));
        const expected = ['TBTC', 'TDOGE', 'TLTC'].flatMap((coin) =>
            types.map((type) => ({ coin, type })),
        );

        expect(Object.isFrozen(SEARCH_TYPES)).toBe(true);
        expect(Object.values(SEARCH_TYPES)).toEqual(types);
        expect(typedSearchReads(results)).toEqual(expected);
        expect(expected).toHaveLength(15);
    });

    it('skips failed chains and chains without totals', () => {
        const results = [
            { coin: 'TBTC', ok: false, data: { totals: { tokens: 1 } } },
            { coin: 'TDOGE', ok: true, data: {} },
            { coin: 'TLTC', ok: true },
        ];

        expect(typedSearchReads(results)).toEqual([]);
    });

    it('accepts finite positive numeric strings and rejects invalid totals', () => {
        const results = [{
            coin: 'TBTC',
            ok: true,
            data: {
                totals: {
                    addresses: '3',
                    broadcasts: Infinity,
                    contracts: 'unknown',
                    tokens: null,
                    transactions: -1,
                },
            },
        }];

        expect(typedSearchReads(results)).toEqual([
            { coin: 'TBTC', type: 'address' },
        ]);
    });

    it('flattens rows from successful typed reads in input order', () => {
        const reads = [
            {
                coin: 'TBTC',
                type: 'address',
                ok: true,
                data: { data: [{ address: 'tb1qexample' }] },
            },
            {
                coin: 'TDOGE',
                type: 'token',
                ok: true,
                data: { data: [{ tick: 'XCHAIN' }] },
            },
        ];
        const matches = searchMatches(reads);

        expect(matches).toEqual([
            {
                coin: 'TBTC',
                type: 'address',
                row: { address: 'tb1qexample' },
            },
            {
                coin: 'TDOGE',
                type: 'token',
                row: { tick: 'XCHAIN' },
            },
        ]);
        expect(singleMatch(matches)).toBeNull();
    });

    it('skips failed typed reads and reads without a data array', () => {
        const reads = [
            { coin: 'TBTC', type: 'token', ok: false, data: { data: [{}] } },
            { coin: 'TDOGE', type: 'token', ok: true, data: {} },
        ];

        expect(searchMatches(reads)).toEqual([]);
    });

    it('returns the only match', () => {
        const match = { coin: 'TLTC', type: 'transaction', row: { tx_hash: 'abc' } };

        expect(singleMatch([match])).toBe(match);
        expect(singleMatch([])).toBeNull();
    });

    it('selects one exact token match per chain regardless of typed row count', () => {
        const matches = [
            ...Array.from({ length: 20 }, () => ({
                coin: 'TBTC', type: 'token', row: { tick: 'XCHAIN' },
            })),
            { coin: 'TDOGE', type: 'token', row: { tick: 'xchain' } },
            { coin: 'TLTC', type: 'token', row: { tick: 'XCHAINER' } },
        ];

        expect(bestMatchTokens(matches, 'XCHAIN')).toEqual([matches[0], matches[20]]);
    });

    it('does not change either input array', () => {
        const results = [{ coin: 'TBTC', ok: true, data: { totals: { tokens: 1 } } }];
        const reads = [{
            coin: 'TBTC',
            type: 'token',
            ok: true,
            data: { data: [{ tick: 'XCHAIN' }] },
        }];
        const resultsBefore = structuredClone(results);
        const readsBefore = structuredClone(reads);

        typedSearchReads(results);
        searchMatches(reads);

        expect(results).toEqual(resultsBefore);
        expect(reads).toEqual(readsBefore);
    });
});
