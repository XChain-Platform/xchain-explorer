// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { NETWORK_COINS, baseOf, networkOf } from '../api/networks.js';

const CONTRACT_ID = /^C:(BTC|DOGE|LTC):(\d+)$/;
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{26,35}$/;
const SEGWIT = /^[02-9ac-hj-np-z]{11,71}$/;
// Dogecoin has no segwit addresses.
const SEGWIT_PREFIX = Object.freeze({
    BTC: 'bc1', TBTC: 'tb1', RBTC: 'bcrt1', LTC: 'ltc1', TLTC: 'tltc1', RLTC: 'rltc1',
});

/** Tells whether length and characters allow a value to be an address, or a contract, seen from a coin. */
export function isAddressLike(value, coin) {
    const text = String(value ?? '');
    if (networkOf(coin) === null) return false;
    if (CONTRACT_ID.test(text) || BASE58.test(text)) return true;
    const prefix = Object.hasOwn(SEGWIT_PREFIX, coin) ? SEGWIT_PREFIX[coin] : null;
    const word = text === text.toUpperCase() ? text.toLowerCase() : text;
    return prefix !== null && word.startsWith(prefix) && SEGWIT.test(word.slice(prefix.length));
}

/** The page of an address, or null for a value that cannot be one. */
export function addressPage(value, coin) {
    return isAddressLike(value, coin) ? addressHref(String(value), coin) : null;
}

export function addressHref(value, coin) {
    const match = CONTRACT_ID.exec(value);
    if (match) {
        const chainCoin = NETWORK_COINS[networkOf(coin)]
            ?.find((candidate) => baseOf(candidate) === match[1]);
        if (chainCoin) return contractHref(match[2], chainCoin);
    }
    return `/${encodeURIComponent(coin)}/address/${encodeURIComponent(value)}`;
}

export function contractHref(index, coin) {
    return `/${encodeURIComponent(coin)}/contract/${encodeURIComponent(index)}`;
}
