// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { addressHref, contractHref } from '../../src/lists/addressHref.js';

describe('list address links', () => {
    it.each([
        ['BTC', 'BTC', 'BTC'],
        ['BTC', 'DOGE', 'DOGE'],
        ['BTC', 'LTC', 'LTC'],
        ['TBTC', 'BTC', 'TBTC'],
        ['TBTC', 'DOGE', 'TDOGE'],
        ['TBTC', 'LTC', 'TLTC'],
        ['RBTC', 'BTC', 'RBTC'],
        ['RBTC', 'DOGE', 'RDOGE'],
        ['RBTC', 'LTC', 'RLTC'],
    ])('links a %s network %s contract id through %s', (coin, chain, chainCoin) => {
        expect(addressHref(`C:${chain}:49`, coin)).toBe(`/${chainCoin}/contract/49`);
    });

    it('links a plain address on the selected coin', () => {
        expect(addressHref('tb1qexample', 'TBTC')).toBe('/TBTC/address/tb1qexample');
    });

    it('encodes address route segments', () => {
        expect(addressHref('an address/with parts', 'T BTC'))
            .toBe('/T%20BTC/address/an%20address%2Fwith%20parts');
    });

    it('links and encodes contract route segments', () => {
        expect(contractHref('5/63', 'T BTC')).toBe('/T%20BTC/contract/5%2F63');
    });
});
