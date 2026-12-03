// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { NETWORK_COINS, baseOf, networkOf } from '../api/networks.js';

const CONTRACT_ID = /^C:(BTC|DOGE|LTC):(\d+)$/;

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
