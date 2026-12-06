// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const REWARD_COINS = new Set(['BTC', 'TBTC', 'RBTC']);

export function loadRewardStats({ client, coin }) {
    if (!REWARD_COINS.has(coin)) return Promise.resolve(null);
    return client.read('rewardStats', { COIN: coin });
}
