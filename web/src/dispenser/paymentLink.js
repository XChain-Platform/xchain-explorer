// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { baseOf } from '../api/networks.js';

const DECIMAL = /^(\d+)(?:\.(\d*))?$/;
const COIN_DECIMALS = 8;
// Digits before the point of the largest amount any of the coins can reach.
const WHOLE_DIGITS = 12;
const SCHEMES = Object.freeze({ BTC: 'bitcoin', DOGE: 'dogecoin', LTC: 'litecoin' });

// Writes a coin amount as a plain decimal, or null when no payment can be exactly that much.
export function coinAmount(value) {
    const match = String(value ?? '').trim().match(DECIMAL);
    if (!match) return null;
    const whole = match[1].replace(/^0+(?=\d)/, '');
    const fraction = (match[2] ?? '').replace(/0+$/, '');
    if (whole.length > WHOLE_DIGITS || fraction.length > COIN_DECIMALS) return null;
    if (whole === '0' && fraction === '') return null;
    return fraction ? `${whole}.${fraction}` : whole;
}

// Names an address and an amount of the chain's own coin the way wallets read them, or null.
export function paymentLink(coin, address, amount) {
    const scheme = SCHEMES[baseOf(coin)];
    const exact = coinAmount(amount);
    return scheme && address && exact ? `${scheme}:${address}?amount=${exact}` : null;
}
