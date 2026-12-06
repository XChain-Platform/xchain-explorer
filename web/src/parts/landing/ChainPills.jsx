// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';
import { Layers3 } from 'lucide-react';
import {
    CHAIN_LABELS, NETWORK_COINS, baseOf,
} from '../../api/networks.js';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import { int } from '../format.js';
import styles from './chainPills.module.css';

const CHAIN_ORDER = Object.freeze({ BTC: 0, LTC: 1, DOGE: 2 });

function route(...segments) {
    return `/${segments.map(segment => encodeURIComponent(segment)).join('/')}`;
}

function orderedCoins(network) {
    return [...(NETWORK_COINS[network] ?? [])].sort(
        (left, right) => CHAIN_ORDER[baseOf(left)] - CHAIN_ORDER[baseOf(right)],
    );
}

function countValue(value) {
    return value == null ? null : int(value);
}

function totalCount(coins, counts) {
    const values = coins
        .map(chainCoin => counts[chainCoin])
        .filter(value => value != null && value !== '' && Number.isFinite(Number(value)));
    if (values.length === 0) return null;
    return int(values.reduce((sum, value) => sum + Number(value), 0));
}

function ChainPills({ network, coin = null, counts = {}, path }) {
    const coins = orderedCoins(network);
    const total = totalCount(coins, counts);

    return (
        <nav className={styles.pills} aria-label="Chain filter">
            <a href={route(network, path)} aria-current={coin === null ? 'page' : undefined}>
                <Layers3 className={styles.allIcon} aria-hidden="true" />
                <span>All chains</span>
                {total === null ? null : <em>{total}</em>}
            </a>
            {coins.map(chainCoin => {
                const count = countValue(counts[chainCoin]);
                return (
                    <a
                        key={chainCoin}
                        href={route(chainCoin, path)}
                        aria-current={coin === chainCoin ? 'page' : undefined}
                    >
                        <span className={styles.chainIcon} aria-hidden="true">
                            <ChainBadge descriptor={chainDescriptor(chainCoin)} size="sm" />
                        </span>
                        <span>{CHAIN_LABELS[baseOf(chainCoin)]}</span>
                        {count === null ? null : <em>{count}</em>}
                    </a>
                );
            })}
        </nav>
    );
}

export { ChainPills };
