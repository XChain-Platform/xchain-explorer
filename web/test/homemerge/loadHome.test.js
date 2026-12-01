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

import { FEE_UNITS, feeUnit, newestAcross, sumTotals } from '../../src/pages/home/loadHome.js';

describe('newestAcross', () => {
    it('merges three chains and returns the eight newest row copies with their coins', () => {
        const chains = [
            {
                coin: 'TBTC',
                rows: [
                    { id: 'b15', timestamp: 15 },
                    { id: 'b12', timestamp: 12 },
                    { id: 'b9', timestamp: 9 },
                    { id: 'b6', timestamp: 6 },
                    { id: 'b3', timestamp: 3 },
                ],
            },
            {
                coin: 'TDOGE',
                rows: [
                    { id: 'd14', timestamp: '14' },
                    { id: 'd11', timestamp: '11' },
                    { id: 'd8', timestamp: '8' },
                    { id: 'd5', timestamp: '5' },
                    { id: 'd2', timestamp: '2' },
                ],
            },
            {
                coin: 'TLTC',
                rows: [
                    { id: 'l13', timestamp: 13 },
                    { id: 'l10', timestamp: 10 },
                    { id: 'l7', timestamp: 7 },
                    { id: 'l4', timestamp: 4 },
                    { id: 'l1', timestamp: 1 },
                ],
            },
        ];

        expect(newestAcross(chains)).toEqual([
            { id: 'b15', timestamp: 15, coin: 'TBTC' },
            { id: 'd14', timestamp: '14', coin: 'TDOGE' },
            { id: 'l13', timestamp: 13, coin: 'TLTC' },
            { id: 'b12', timestamp: 12, coin: 'TBTC' },
            { id: 'd11', timestamp: '11', coin: 'TDOGE' },
            { id: 'l10', timestamp: 10, coin: 'TLTC' },
            { id: 'b9', timestamp: 9, coin: 'TBTC' },
            { id: 'd8', timestamp: '8', coin: 'TDOGE' },
        ]);
    });

    it('keeps chain order and then input order when timestamps tie', () => {
        const chains = [
            { coin: 'TBTC', rows: [{ id: 'b1', timestamp: 10 }, { id: 'b2', timestamp: 10 }] },
            { coin: 'TDOGE', rows: [{ id: 'd1', timestamp: 10 }, { id: 'd2', timestamp: 10 }] },
        ];

        expect(newestAcross(chains).map(({ id }) => id)).toEqual(['b1', 'b2', 'd1', 'd2']);
    });

    it('skips a chain whose rows are undefined', () => {
        const chains = [
            { coin: 'TBTC', rows: [{ id: 'b1', timestamp: 1 }] },
            { coin: 'TDOGE', rows: undefined },
            { coin: 'TLTC', rows: [{ id: 'l2', timestamp: 2 }] },
        ];

        expect(newestAcross(chains)).toEqual([
            { id: 'l2', timestamp: 2, coin: 'TLTC' },
            { id: 'b1', timestamp: 1, coin: 'TBTC' },
        ]);
    });

    it('honors a requested count of three', () => {
        const chains = [{
            coin: 'TBTC',
            rows: [
                { id: 'b1', timestamp: 1 },
                { id: 'b4', timestamp: 4 },
                { id: 'b2', timestamp: 2 },
                { id: 'b3', timestamp: 3 },
            ],
        }];

        expect(newestAcross(chains, 3).map(({ id }) => id)).toEqual(['b4', 'b3', 'b2']);
    });

    it('does not change input arrays or rows', () => {
        const first = { id: 'first', timestamp: 1, coin: 'original' };
        const second = { id: 'second', timestamp: 2 };
        const rows = [first, second];
        const chains = [{ coin: 'TBTC', rows }];
        const originalRows = [...rows];

        const result = newestAcross(chains);

        expect(rows).toEqual(originalRows);
        expect(rows[0]).toBe(first);
        expect(rows[1]).toBe(second);
        expect(first).toEqual({ id: 'first', timestamp: 1, coin: 'original' });
        expect(second).toEqual({ id: 'second', timestamp: 2 });
        expect(result[0]).not.toBe(second);
        expect(result[1]).not.toBe(first);
    });
});

describe('sumTotals', () => {
    it('adds finite numeric values and ignores non-numeric values', () => {
        expect(sumTotals(['10', 5, null, 'abc', undefined])).toBe(15);
    });

    it('returns zero for no values', () => {
        expect(sumTotals([])).toBe(0);
    });
});

describe('feeUnit', () => {
    it.each([
        ['BTC', 'sats/vB'],
        ['DOGE', 'koinu/byte'],
        ['LTC', 'lits/byte'],
        ['TBTC', 'base units'],
    ])('returns the fee unit for %s', (base, expected) => {
        expect(feeUnit(base)).toBe(expected);
    });

    it('uses base units for inherited object keys', () => {
        expect(feeUnit('toString')).toBe('base units');
    });

    it('exports a frozen fee-unit map', () => {
        expect(FEE_UNITS).toEqual({
            BTC: 'sats/vB',
            DOGE: 'koinu/byte',
            LTC: 'lits/byte',
        });
        expect(Object.isFrozen(FEE_UNITS)).toBe(true);
    });
});
