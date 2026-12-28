// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { NETWORK_CACHE_MS, TAB_COUNT_CACHE_MS } from '../../api/client.js';
import { tokenRouteReads } from '../../pages/token/loadToken.js';

function startRead(prefetch, request, options) {
    try {
        return Promise.resolve(prefetch(request.endpoint, request.params, options));
    } catch (error) {
        return Promise.reject(error);
    }
}

export function startTokenData(client, route, _storage) {
    if (
        !client?.prefetch
        || route?.kind !== 'page'
        || route.page !== 'token'
        || typeof route.coin !== 'string'
        || typeof route.id !== 'string'
    ) return null;

    const requests = tokenRouteReads(route.coin, route.id);
    const pending = [
        startRead(client.prefetch, requests.token),
        startRead(client.prefetch, requests.network, { cacheMs: NETWORK_CACHE_MS }),
        startRead(client.prefetch, requests.markets),
        startRead(client.prefetch, requests.counts, { cacheMs: TAB_COUNT_CACHE_MS }),
        startRead(client.prefetch, requests.prices, requests.prices.options),
    ];
    return Promise.allSettled(pending);
}
