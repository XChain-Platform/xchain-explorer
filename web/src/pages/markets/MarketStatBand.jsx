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
    Activity, ChartCandlestick, Handshake,
} from 'lucide-react';
import * as Lucide from 'lucide-react';
import { StatCard } from '../../parts/StatCard.jsx';
import { int } from '../../parts/format.js';
import { ChainSplit } from '../../parts/landing/ChainSplit.jsx';
import { WindowPill } from '../../parts/landing/LandingCard.jsx';
import styles from './marketStatBand.module.css';

const { Tag } = Lucide;

function Label({ icon: Icon, children }) {
    return (
        <span className={styles.label}>
            <Icon size={14} aria-hidden="true" />
            <span>{children}</span>
        </span>
    );
}

function Fraction({ value, total }) {
    return (
        <>
            {int(value)}
            <span className={styles.valueSuffix}> of {int(total)}</span>
        </>
    );
}

function noTradeText(count) {
    if (count === 0) return 'Every pair has traded';
    if (count === 1) return '1 pair has no trade yet';
    return `${int(count)} pairs have no trade yet`;
}

function activeText(count) {
    if (count === 0) return 'No pair traded in the last 24 h';
    if (count === 1) return '1 pair traded in the last 24 h';
    return `${int(count)} pairs traded in the last 24 h`;
}

function Sub({ children, window }) {
    return (
        <span className={styles.sub}>
            {children}
            <WindowPill>{window}</WindowPill>
        </span>
    );
}

export function MarketStatBand({ summary }) {
    if (summary === null) return null;

    const { counts, byChain } = summary;
    const networkView = summary.coins.length > 1;
    const unpriced = counts.listed - counts.priced;

    return (
        <section className={styles.band} aria-label="Market statistics">
            <StatCard
                label={<Label icon={ChartCandlestick}>Markets listed</Label>}
                value={int(counts.listed)}
                sub={(
                    <Sub window="all time">
                        {networkView ? (
                            <ChainSplit
                                items={byChain.listed}
                                label="Markets listed by chain"
                            />
                        ) : null}
                    </Sub>
                )}
            />
            <StatCard
                label={<Label icon={Tag}>With a last price</Label>}
                value={<Fraction value={counts.priced} total={counts.listed} />}
                sub={(
                    <Sub window="all time">
                        <span>{noTradeText(unpriced)}</span>
                    </Sub>
                )}
            />
            <StatCard
                label={<Label icon={Activity}>Active markets</Label>}
                value={<Fraction value={counts.active} total={counts.listed} />}
                sub={(
                    <Sub window="last 24 h">
                        <span>{activeText(counts.active)}</span>
                    </Sub>
                )}
            />
            <StatCard
                label={<Label icon={Handshake}>Order fills</Label>}
                value={int(counts.fills)}
                sub={(
                    <Sub window="all time">
                        {networkView ? (
                            <ChainSplit
                                items={byChain.fills}
                                label="Order fills by chain"
                            />
                        ) : null}
                    </Sub>
                )}
            />
        </section>
    );
}
