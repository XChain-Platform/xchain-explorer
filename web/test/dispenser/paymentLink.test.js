// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { coinAmount, paymentLink } from '../../src/dispenser/paymentLink.js';

describe('coinAmount', () => {
    it.each([
        ['0.00000546', '0.00000546'], ['0.00000001', '0.00000001'], ['0.12345678', '0.12345678'],
        ['0.00100000', '0.001'], ['0.100000000000', '0.1'], ['5', '5'], ['5.0', '5'], ['5.', '5'],
        ['100', '100'], ['1000000', '1000000'], ['21000000.00000001', '21000000.00000001'],
        ['007.5', '7.5'], [' 0.1 ', '0.1'],
    ])('writes %j as %j', (value, text) => {
        expect(coinAmount(value)).toBe(text);
    });

    it.each([
        ['0'], ['0.00000000'], [''], [null], [undefined], ['0.000000001'], ['0.123456789'], ['5.46e-6'],
        [5e-7], ['.5'], ['-1'], ['+1'], ['1,000'], ['0,5'], ['1 BTC'], ['1&amount=2'], ['NaN'], ['0x10'],
        ['1000000000000'], ['9'.repeat(10000)],
    ])('refuses %j instead of rounding or guessing', (value) => {
        expect(coinAmount(value)).toBeNull();
    });
});

describe('paymentLink', () => {
    it.each([
        ['BTC', 'bitcoin'], ['TBTC', 'bitcoin'], ['RBTC', 'bitcoin'],
        ['LTC', 'litecoin'], ['TLTC', 'litecoin'], ['RLTC', 'litecoin'],
        ['DOGE', 'dogecoin'], ['TDOGE', 'dogecoin'], ['RDOGE', 'dogecoin'],
    ])('names %s addresses with %s:', (coin, scheme) => {
        expect(paymentLink(coin, 'ADDRESS', '0.00000546')).toBe(`${scheme}:ADDRESS?amount=0.00000546`);
    });

    it.each([['0.00000001'], ['21000000.00000001']])('keeps %s as plain digits', (amount) => {
        expect(paymentLink('BTC', 'ADDRESS', amount)).toBe(`bitcoin:ADDRESS?amount=${amount}`);
    });

    it.each([
        ['an unknown chain', 'XYZ', 'ADDRESS', '1'], ['no address', 'BTC', null, '1'],
        ['no amount', 'BTC', 'ADDRESS', null], ['an amount finer than the coin', 'BTC', 'ADDRESS', '0.000000001'],
    ])('makes none for %s', (name, coin, address, amount) => {
        expect(paymentLink(coin, address, amount)).toBeNull();
    });
});
