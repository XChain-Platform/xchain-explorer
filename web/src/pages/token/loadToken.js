// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { isDetailMiss, missFromError } from '../detailMiss.js';
import { arrivedRound, readPriceRound } from '../prices/priceRound.js';

export const TOKEN_COUNTS_ENDPOINT = 'tokenCounts';

export function tokenRouteReads(coin, tick) {
    const route = { COIN: coin };
    const subject = { ...route, QUERY: tick, TICK: tick };
    return Object.freeze({
        token: Object.freeze({ endpoint: 'token', params: { ...route, QUERY: tick } }),
        network: Object.freeze({ endpoint: 'network', params: route }),
        markets: Object.freeze({ endpoint: 'tokenMarkets', params: { ...route, TICK: tick } }),
        counts: Object.freeze({ endpoint: TOKEN_COUNTS_ENDPOINT, params: subject }),
        prices: Object.freeze({
            endpoint: 'priceSnapshots',
            params: route,
            options: { query: { limit: 100 } },
        }),
    });
}

export async function loadToken(client, coin, tick) {
    const requests = tokenRouteReads(coin, tick);
    const pageReads = Promise.allSettled([
        client.read(requests.token.endpoint, requests.token.params),
        client.readNetwork(requests.network.params.COIN),
        client.read(requests.markets.endpoint, requests.markets.params),
    ]);
    const priceRead = readPriceRound(
        client.read(requests.prices.endpoint, requests.prices.params, requests.prices.options),
    );
    const [tokenResult, networkResult, marketsResult] = await pageReads;

    if (tokenResult.status === 'rejected') {
        if (missFromError('token', tokenResult.reason)) return { miss: true };
        throw tokenResult.reason;
    }

    const token = tokenResult.value;
    if (isDetailMiss('token', { status: 200, body: token })) return { miss: true };
    if (networkResult.status === 'rejected') throw networkResult.reason;

    const marketsResponse = marketsResult.status === 'fulfilled'
        ? marketsResult.value
        : { data: [], total: 0 };
    const markets = Array.isArray(marketsResponse?.data)
        ? marketsResponse.data
        : [];

    // Only the page with a fee price row can fill a late price in.
    const price = isFeeToken(token)
        ? await arrivedRound(priceRead)
        : { priceRound: await priceRead };

    return {
        miss: false,
        token,
        network: networkResult.value,
        markets,
        marketsResponse,
        market: marketFor(markets, tick),
        ...price,
    };
}

// Network fees are priced in XCHAIN, so it alone has a fee price
export function isFeeToken(token) {
    return token?.info?.tick === 'XCHAIN';
}

export function marketFor(rows, tick) {
    if (!Array.isArray(rows)) return null;

    let selected = null;
    let selectedUpdated = 0;

    for (const row of rows) {
        if (row?.tick1 !== tick && row?.tick2 !== tick) continue;

        const updated = Number(row.last_updated ?? 0);
        if (selected === null || updated > selectedUpdated) {
            selected = row;
            selectedUpdated = updated;
        }
    }

    return selected;
}

export function marketSide(market, tick) {
    if (!market) return null;
    return market.tick1 === tick ? 'tick1' : 'tick2';
}

export function hasTrades(price) {
    const numericPrice = Number(price);
    return Number.isFinite(numericPrice) && numericPrice > 0;
}

export function padlock(token) {
    const locked = Boolean(token?.locks?.max_supply);
    return { locked, label: locked ? 'Locked' : 'Unlocked' };
}

export function tokenTitle(tisName, tick) {
    const trimmedName = typeof tisName === 'string' ? tisName.trim() : '';
    const title = trimmedName || tick;
    return { title, sub: title === tick ? null : tick };
}
