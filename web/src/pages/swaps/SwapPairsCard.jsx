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
import { bridgeCoin } from '../../lists/bridgeSegments.js';
import { ago, int } from '../../parts/format.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { RankedList } from '../../parts/landing/RankedList.jsx';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import styles from './swapPairsCard.module.css';

const { Trophy } = Lucide;

function PairSide({ coin, sideCoin, tick }) {
    if (tick == null) return <span>{sideCoin}</span>;

    const tokenCoin = bridgeCoin(coin, sideCoin) ?? coin;
    return (
        <a href={`/${tokenCoin}/token/${encodeURIComponent(tick)}`}>
            {tick}
        </a>
    );
}

function pairIdentity(pair) {
    return (
        <span className={styles.pair}>
            <ChainBadge descriptor={chainDescriptor(pair.coin)} size="sm" />
            <span className={styles.sides}>
                <PairSide coin={pair.coin} sideCoin={pair.a_coin} tick={pair.a_tick} />
                <span className={styles.separator} aria-hidden="true">/</span>
                <PairSide coin={pair.coin} sideCoin={pair.b_coin} tick={pair.b_tick} />
            </span>
        </span>
    );
}

function pairItems(data, max) {
    const pairs = Array.isArray(data?.top_pairs) ? data.top_pairs : [];
    return pairs.slice(0, max).map((pair) => ({
        key: `${pair.coin}:${pair.rank}:${pair.a_tick ?? pair.a_coin}:${pair.b_tick ?? pair.b_coin}`,
        primary: pairIdentity(pair),
        secondary: `last ${ago(pair.last_time)}`,
        value: `${int(pair.swaps)} ${Number(pair.swaps) === 1 ? 'swap' : 'swaps'}`,
    }));
}

export function SwapPairsCard({ data, max = 3 }) {
    return (
        <LandingCard
            icon={Trophy}
            title="Most swapped pairs"
            window="all time"
            note="Counts every offer in either direction, cancelled and invalid included."
        >
            <RankedList
                items={pairItems(data, max)}
                ariaLabel="Most swapped pairs"
                emptyText="No swaps yet."
                loading={data === null}
            />
        </LandingCard>
    );
}
