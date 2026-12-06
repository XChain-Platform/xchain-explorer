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

import { mergeNewestBy } from '../../src/lists/multiChainSort.js';

const chains = [
    {
        coin: 'TLTC',
        rows: [
            { id: 'ltc-new', last_updated: '1796061938' },
            { id: 'ltc-tie', last_updated: '1796061936' },
            { id: 'ltc-missing' },
        ],
    },
    { coin: 'TDOGE', rows: [
        { id: 'doge-new', last_updated: '1796061937' },
        { id: 'doge-tie', last_updated: '1796061936' },
        { id: 'doge-invalid', last_updated: 'unknown' },
    ] },
    { coin: 'TLTC' },
    { coin: 'TBTC', rows: [
        { id: 'btc-new', last_updated: '1796061939' },
        { id: 'btc-tie-first', last_updated: '1796061936' },
        { id: 'btc-tie-second', last_updated: '1796061936' },
    ] },
];

describe('multi-chain sorting', () => {
    it('merges numeric strings newest first with deterministic ties and invalid values last', () => {
        expect(mergeNewestBy(chains, 'last_updated').map(({ id, coin }) => [id, coin])).toEqual([
            ['btc-new', 'TBTC'],
            ['ltc-new', 'TLTC'],
            ['doge-new', 'TDOGE'],
            ['btc-tie-first', 'TBTC'],
            ['btc-tie-second', 'TBTC'],
            ['doge-tie', 'TDOGE'],
            ['ltc-tie', 'TLTC'],
            ['doge-invalid', 'TDOGE'],
            ['ltc-missing', 'TLTC'],
        ]);
    });

    it('applies the count without changing input arrays or rows', () => {
        const original = structuredClone(chains);

        expect(mergeNewestBy(chains, 'last_updated', 2).map(({ id }) => id))
            .toEqual(['btc-new', 'ltc-new']);
        expect(chains).toEqual(original);
    });
});
