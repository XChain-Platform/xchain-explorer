// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { fanout } from '../../api/fanout.js';
import { NETWORK_COINS, networkOf } from '../../api/networks.js';
import { governanceSectionCounting } from './governanceStats.js';

export async function loadGovernanceStats({ client, coin, network }) {
    const coins = NETWORK_COINS[network ?? networkOf(coin)];
    const reads = await fanout(coins, (currentCoin) => (
        client.read('governanceStats', { COIN: currentCoin })
    ));
    const current = reads.find((read) => read.coin === coin);

    if (!current?.ok) throw current?.error;

    return {
        stats: current.data,
        chains: reads.map((read) => ({
            coin: read.coin,
            total: read.ok && !governanceSectionCounting(read.data, 'polls')
                ? read.data.polls.total ?? null
                : null,
        })),
    };
}
