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
import { Tag } from '../../parts/Tag.jsx';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import { actionsLabel, formatGap } from './blocksLandingData.js';
import styles from './latestBlocks.module.css';

const NOTE = 'Gap is the time since the block before it. Testnet block times can run ahead of the clock and out of order, so a gap can be negative.';

function SyncTag({ sync }) {
    if (!sync) return null;
    const Icon = sync.tone === 'success'
        ? Lucide.CircleCheck
        : (sync.tone === 'warning' ? Lucide.RefreshCw : null);

    return (
        <Tag tone={sync.tone} className={styles.sync}>
            {Icon ? <Icon size={12} aria-hidden="true" /> : null}
            <span>{sync.pill}</span>
        </Tag>
    );
}

function BlockTile({ coin, row, index }) {
    const block = row.block;
    return (
        <a
            className={styles.tile}
            href={`/${encodeURIComponent(coin)}/block/${encodeURIComponent(String(block ?? ''))}`}
            key={`${coin}-${block}-${index}`}
        >
            <strong className={styles.block} data-link-text>{int(block)}</strong>
            <span className={styles.detail}>{formatGap(row.gap)}</span>
            <span className={styles.detail}>{actionsLabel(row.actions)}</span>
        </a>
    );
}

function ChainColumn({ chain, coin, loading }) {
    const label = CHAIN_LABELS[baseOf(coin)] ?? coin;
    let body;

    if (loading) {
        body = <p className={styles.state} aria-busy="true">Loading</p>;
    } else if (chain.blocksFailed) {
        body = <p className={styles.state}>Blocks unavailable</p>;
    } else if (chain.latest.length === 0) {
        body = <p className={styles.state}>No blocks indexed yet</p>;
    } else {
        body = (
            <div className={styles.tiles}>
                {chain.latest.slice(0, 6).map((row, index) => (
                    <BlockTile coin={coin} row={row} index={index} key={`${coin}-${index}`} />
                ))}
            </div>
        );
    }

    return (
        <section className={styles.chain} aria-label={`${label} latest blocks`}>
            <div className={styles.chainHead}>
                <div className={styles.chainName}>
                    <span className={styles.chainBadge}>
                        <ChainBadge descriptor={chainDescriptor(coin)} size="sm" />
                    </span>
                    <strong>{label}</strong>
                </div>
                <SyncTag sync={chain?.sync} />
            </div>
            {body}
        </section>
    );
}

export function LatestBlocks({ data, coins = [] }) {
    const chains = data?.chains ?? coins.map((coin) => ({ coin }));

    return (
        <LandingCard
            icon={Lucide.Workflow}
            title="Latest blocks"
            window="newest 6 per chain"
            className={styles.card}
        >
            <div className={styles.chains}>
                {chains.map((chain) => (
                    <ChainColumn
                        chain={chain}
                        coin={chain.coin}
                        loading={data === null}
                        key={chain.coin}
                    />
                ))}
            </div>
            <p className={styles.note}>{NOTE}</p>
        </LandingCard>
    );
}
