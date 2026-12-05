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

const INITIAL_BALANCES_LIMIT = 500;

export async function loadAddress(client, coin, address) {
    const routeParams = { COIN: coin, QUERY: address };
    let loaded;
    try {
        loaded = await Promise.all([
            client.read('address', routeParams),
            client.readNetwork(coin),
            client.read('addressBalances', routeParams, {
                query: { limit: INITIAL_BALANCES_LIMIT },
            }),
            client.readCount('addressHistory', routeParams),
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
