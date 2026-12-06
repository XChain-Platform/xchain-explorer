// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { coinsOfChain, networkOf } from '../api/networks.js'

export function bridgeCoin(coin, chain) {
    return coinsOfChain(networkOf(coin), chain)[0] ?? null
}

export function bridgeSegments(row, coin) {
    return [
        { amount: row.amount, tick: row.tick },
        { text: ' from ' + row.src_chain + ' ' },
        { address: row.src_address, coin: bridgeCoin(coin, row.src_chain) },
        { text: ' to ' + row.dest_chain + ' ' },
        { address: row.dest_address, coin: bridgeCoin(coin, row.dest_chain) },
    ]
}
