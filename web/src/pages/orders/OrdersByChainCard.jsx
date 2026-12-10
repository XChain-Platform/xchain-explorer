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
import * as Lucide from 'lucide-react';
import { baseOf, CHAIN_LABELS } from '../../api/networks.js';
import { int } from '../../parts/format.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { LeaderBar } from '../../parts/landing/Leaderboard.jsx';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import styles from './ordersByChainCard.module.css';

const { ChartBar } = Lucide;

function chainName(coin) {
    return CHAIN_LABELS[baseOf(coin)] ?? coin;
}

function OrdersByChainRows({ rows }) {
    if (rows.length === 0) return <p className={styles.status}>No chain answered.</p>;

    const max = Math.max(...rows.map((row) => row.total));
    return (
        <ol className={styles.rows}>
            {rows.map(({ coin, total }) => {
                const descriptor = chainDescriptor(coin);
                return (
                    <li className={styles.row} key={coin}>
                        <span className={styles.chain}>
                            <span className={styles.badge}>
                                <ChainBadge descriptor={descriptor} size="sm" />
                            </span>
                            <a href={`/${encodeURIComponent(coin)}/orders`}>
                                {chainName(coin)}
                            </a>
                        </span>
                        <LeaderBar
                            value={total}
                            max={max}
                            scale="linear"
                            color={descriptor.color}
                            label={int(total)}
                        />
                    </li>
                );
            })}
        </ol>
    );
}

export function OrdersByChainCard({ data }) {
    return (
        <LandingCard icon={ChartBar} title="Orders by chain" window="all time">
            {data === null ? (
                <p className={styles.status} aria-busy="true">Loading</p>
            ) : (
                <OrdersByChainRows rows={data.by_chain} />
            )}
        </LandingCard>
    );
}
