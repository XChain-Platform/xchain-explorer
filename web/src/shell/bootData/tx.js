// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { loadTransaction } from '../../pages/tx/loadTransaction.js';

export function startTxData(client, route, _storage) {
    const hash = route?.hash ?? route?.id;
    if (
        typeof client?.prefetch !== 'function'
        || route?.page !== 'tx'
        || typeof route.coin !== 'string'
        || route.coin.length === 0
        || typeof hash !== 'string'
        || hash.length === 0
    ) return null;

    return loadTransaction(client, route.coin, hash, client.prefetch).catch(() => null);
}
