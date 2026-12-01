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

export async function loadAddress(client, coin, address) {
    let loaded;
    try {
        loaded = await Promise.all([
            client.read('address', { COIN: coin, QUERY: address }),
            client.readNetwork(coin),
            client.read('addressBalances', { COIN: coin, QUERY: address }, {
                query: { limit: 25 },
            }),
            client.readCount('addressHistory', { COIN: coin, QUERY: address }),
        ]);
    } catch (error) {
        if (missFromError('address', error)) return { miss: true };
        throw error;
    }

    const [info, network, balances, history] = loaded;
    return {
        miss: false,
        info,
        network,
        balances,
        historyTotal: history.total,
        historyFirst: history.data?.[0] ?? null,
    };
}
