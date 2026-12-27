// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { missFromError } from '../detailMiss.js';
import { NETWORK_CACHE_MS, TAB_COUNT_CACHE_MS } from '../../api/client.js';
import { loadAddressPending } from './loadAddressPending.js';
import { readRound } from '../prices/priceLanding.js';

const INITIAL_BALANCES_LIMIT = 500;
export const ADDRESS_COUNTS_ENDPOINT = 'addressCounts';

export function addressParams(coin, address) {
    return { COIN: coin, QUERY: address };
}

function readNetwork(client, coin, read) {
    if (read === client.read && typeof client.readNetwork === 'function') {
        return client.readNetwork(coin);
    }
    return read('network', { COIN: coin }, { cacheMs: NETWORK_CACHE_MS });
}

function readHistoryCount(client, params, read) {
    if (read === client.read && typeof client.readCount === 'function') {
        return client.readCount('addressHistory', params);
    }
    return read('addressHistory', params, {
        query: { limit: 1 },
        cacheMs: TAB_COUNT_CACHE_MS,
    });
}

export function readAddressCounts(client, coin, address, read = client.readTabCounts) {
    const params = addressParams(coin, address);
    if (read === client.readTabCounts) return read(ADDRESS_COUNTS_ENDPOINT, params);
    return read(ADDRESS_COUNTS_ENDPOINT, params, { cacheMs: TAB_COUNT_CACHE_MS });
}

export function startAddressReads(client, coin, address, read = client.read) {
    const routeParams = addressParams(coin, address);
    return [
        read('address', routeParams),
        readNetwork(client, coin, read),
        read('addressBalances', routeParams, {
            query: { limit: INITIAL_BALANCES_LIMIT },
        }),
        readHistoryCount(client, routeParams, read),
        loadAddressPending(client, coin, address, read),
        read('priceSnapshots', { COIN: coin }, { query: { limit: 100 } }),
    ];
}

export async function loadAddress(client, coin, address, read = client.read) {
    const loaded = await Promise.allSettled(startAddressReads(client, coin, address, read));
    const pendingResult = loaded[4];
    const pending = pendingResult.status === 'fulfilled'
        ? pendingResult.value
        : { data: [], total: 0, totals: [] };
    const hasPending = (pending?.data?.length ?? 0) > 0 || (pending?.totals?.length ?? 0) > 0;
    const value = (index, fallback, page = 'address') => {
        const result = loaded[index];
        if (result.status === 'fulfilled') return result.value;
        if (missFromError(page, result.reason)) return fallback;
        throw result.reason;
    };
    const info = value(0, null);
    if (info === null && !hasPending) return { miss: true };
    const network = value(1, null);
    const balances = value(2, { data: [], total: 0 });
    const history = value(3, { data: [], total: 0 });
    const priceRound = loaded[5].status === 'fulfilled' ? loaded[5].value : null;
    return {
        miss: false,
        info,
        network,
        balances,
        pending,
        historyTotal: history.total,
        historyFirst: history.data?.[0] ?? null,
        priceRound: readRound(priceRound),
    };
}
