// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import * as Lucide from 'lucide-react';
import { PageLink } from '../../links/FieldLink.jsx';
import { ChainSplit } from '../../parts/landing/ChainSplit.jsx';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { ago, amt } from '../../parts/format.js';
import { MarketPairList } from './MarketPairList.jsx';
import styles from './marketActivityCard.module.css';

function signedPercent(value) {
    const formatted = amt(value);
    const sign = Number(value) > 0 && !formatted.startsWith('+') ? '+' : '';
    return `${sign}${formatted}%`;
}

function pairKey(row) {
    return `${row.coin}-${row.id}`;
}

function volumeRows(rows) {
    return rows.map((row) => ({
        ...row,
        key: pairKey(row),
        sub: `24 h change ${signedPercent(row.change_24h)}`,
        value: amt(row.volume_24h),
        unit: row.tick2,
    }));
}

function moverRows(rows) {
    return rows.map((row) => ({
        ...row,
        key: pairKey(row),
        sub: `last price ${amt(row.price)} ${row.tick2}`,
        value: signedPercent(row.change_24h),
        tone: Number(row.change_24h) < 0 ? 'down' : 'up',
    }));
}

function EmptyState({ icon: Icon, title, children }) {
    return (
        <div className={styles.emptyState}>
            <Icon size={18} aria-hidden="true" />
            <div>
                <strong>{title}</strong>
                <p>{children}</p>
            </div>
        </div>
    );
}

function LastTrade({ trade }) {
    if (trade === null) return 'No market has traded yet.';
    const token = (tick) => <PageLink kind="token" value={tick} coin={trade.coin}>{tick}</PageLink>;
    return (
        <>
            Last trade, all time: {token(trade.tick1)}/{token(trade.tick2)} at {amt(trade.price)}
            {' '}({amt(trade.amount)} {token(trade.tick1)}, {trade.type}), {ago(trade.block_time)}.
        </>
    );
}

export function MarketActivityCard({ summary }) {
    if (summary === null) return null;

    const hasVolume = summary.topVolume.length > 0;
    const hasMovers = summary.movers.length > 0;
    const chainVolume = summary.byChain.nativeVolume.map(({ coin, value }) => ({
        coin,
        value: amt(value),
    }));

    return (
        <LandingCard
            icon={Lucide.Trophy}
            title="Top markets by volume"
            window="last 24 h"
        >
            {hasVolume ? (
                <MarketPairList rows={volumeRows(summary.topVolume)} />
            ) : (
                <EmptyState
                    icon={Lucide.Moon}
                    title="No market traded in the last 24 hours"
                >
                    <LastTrade trade={summary.lastTrade} />
                </EmptyState>
            )}

            {hasMovers ? (
                <section className={styles.movers}>
                    <h4 className={styles.label}>Biggest movers</h4>
                    <MarketPairList rows={moverRows(summary.movers)} />
                </section>
            ) : (
                <EmptyState
                    icon={Lucide.TrendingUp}
                    title="Biggest movers: every 24 h change is 0"
                >
                    Movers appear here once a pair trades twice inside 24 hours.
                </EmptyState>
            )}

            <section className={styles.chainVolume}>
                <h4 className={styles.label}>24 h volume by chain</h4>
                <ChainSplit items={chainVolume} names label="24 h volume by chain" />
            </section>
        </LandingCard>
    );
}
