// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    CHAIN_LABELS,
    NETWORK_LABELS,
    NETWORKS,
    baseOf,
    networkOf,
} from '../api/networks.js';
import { listConfig as registryListConfig } from '../templates/listRegistry.js';

export function listHref(
    { coin, network = networkOf(coin), path },
    { listConfig = registryListConfig } = {},
) {
    if (listConfig(path)?.multiChain === true && NETWORKS.includes(network)) {
        return `/${network}/${path}`;
    }
    return `/${coin}/${path}`;
}

export function listSubline({ network, coins }) {
    if (coins.length === 1) {
        const coin = coins[0];
        return `${CHAIN_LABELS[baseOf(coin)]} (${coin}) · ${NETWORK_LABELS[network]}`;
    }
    return `All chains · ${NETWORK_LABELS[network]}`;
}
