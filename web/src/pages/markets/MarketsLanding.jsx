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

import { CHAIN_LABELS, baseOf } from '../../api/networks.js';
import { StatCard } from '../../parts/StatCard.jsx';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { PageState } from '../../shell/PageState.jsx';
import { MarketActivityCard } from './MarketActivityCard.jsx';
import {
    NewestMarketsCard,
    PricedMarketsCard,
} from './MarketListCards.jsx';
import { MarketStatBand } from './MarketStatBand.jsx';
import styles from './marketsLanding.module.css';

const STATS = [
    { field: 'listed', label: 'Markets listed', icon: Lucide.ChartCandlestick },
    { field: 'priced', label: 'With a last price', icon: Lucide.Tag },
    { field: 'active', label: 'Active markets', icon: Lucide.Activity },
    { field: 'fills', label: 'Order fills', icon: Lucide.Handshake },
];

function statValue(summary, field) {
    const value = summary.counts[field];
    if (value === null) return 'Still counting';
    if (field === 'priced' || field === 'active') {
        return summary.counts.listed === null
            ? 'Still counting'
            : `${value.toLocaleString('en-US')} of ${summary.counts.listed.toLocaleString('en-US')}`;
    }
    return value.toLocaleString('en-US');
}

function CountingStatBand({ summary }) {
    return (
        <section className={styles.statBand} aria-label="Market statistics">
            {STATS.map(({ field, label, icon: Icon }) => (
                <StatCard
                    key={field}
                    label={(
                        <span className={styles.statLabel}>
                            <Icon size={14} aria-hidden="true" />
                            <span>{label}</span>
                        </span>
                    )}
                    value={statValue(summary, field)}
                />
            ))}
        </section>
    );
}

function CountingCard({ icon, title, window }) {
    return (
        <LandingCard icon={icon} title={title} window={window}>
            <p className={styles.counting}>Still counting</p>
        </LandingCard>
    );
}

function hasCountingStats(summary) {
    return Object.values(summary.counts).some((value) => value === null);
}

function missingLine(failed) {
    const names = failed.map((coin) => CHAIN_LABELS[baseOf(coin)] ?? coin);
    return `Summary missing for ${names.join(', ')}.`;
}

export function marketsSub({ coin, data }) {
    const merged = coin ? '' : ', every chain merged';
    const base = `One row per trading pair${merged}`;
    const complete = data
        && data.chains.every(({ error, stats }) => (
            !error && typeof stats?.markets_total === 'number'
        ));
    if (!complete) return base;

    const total = data.chains.reduce((sum, { stats }) => sum + stats.markets_total, 0);
    return `${total.toLocaleString('en-US')} markets, one row per trading pair${merged}`;
}

export function MarketsBody({ data, error }) {
    if (data === null) return <PageState loading error={error} />;
    if (data.merged === null) {
        return <p className={styles.unavailable}>Market summary unavailable.</p>;
    }

    const { merged } = data;
    const activityCounting = merged.topVolume === null
        || merged.movers === null
        || merged.byChain.nativeVolume === null;

    return (
        <div className={styles.body}>
            {merged.failed.length > 0 ? (
                <p className={styles.missing}>{missingLine(merged.failed)}</p>
            ) : null}
            {hasCountingStats(merged) ? (
                <CountingStatBand summary={merged} />
            ) : (
                <MarketStatBand summary={merged} />
            )}
            <div className={styles.columns}>
                {activityCounting ? (
                    <CountingCard
                        icon={Lucide.Trophy}
                        title="Top markets by volume"
                        window="last 24 h"
                    />
                ) : (
                    <MarketActivityCard summary={merged} />
                )}
                {merged.priced === null ? (
                    <CountingCard
                        icon={Lucide.Tag}
                        title="Markets with a last price"
                        window="all time"
                    />
                ) : (
                    <PricedMarketsCard summary={merged} />
                )}
                {merged.newest === null ? (
                    <CountingCard
                        icon={Lucide.Sparkles}
                        title="Newest markets"
                        window={merged.coins.length > 1 ? 'newest per chain' : 'newest first'}
                    />
                ) : (
                    <NewestMarketsCard summary={merged} />
                )}
            </div>
        </div>
    );
}
