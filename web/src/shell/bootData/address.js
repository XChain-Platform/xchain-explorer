// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    readAddressCounts,
    startAddressReads,
} from '../../pages/address/loadAddress.js';

function canPlan(client, route) {
    return typeof client?.prefetch === 'function'
        && route?.page === 'address'
        && typeof route.coin === 'string'
        && route.coin.length > 0
        && typeof route.id === 'string'
        && route.id.length > 0;
}

export function startAddressData(client, route, storage) {
    if (!canPlan(client, route)) return null;
    const reads = [
        ...startAddressReads(client, route.coin, route.id, client.prefetch),
        readAddressCounts(client, route.coin, route.id, client.prefetch),
    ];
    return Promise.allSettled(reads);
}
