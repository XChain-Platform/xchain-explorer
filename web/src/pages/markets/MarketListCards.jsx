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
import { amt } from '../../parts/format.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { MarketPairList } from './MarketPairList.jsx';
import { compareDecimal } from './marketStats.js';
import styles from './marketListCards.module.css';

const { Sparkles, Tag } = Lucide;

function isPositive(value) {
    return compareDecimal(value, '0') > 0;
}

function rowKey(row) {
    return `${row.coin}:${row.id}`;
}

function pricedSub({ bid, ask }) {
    const hasBid = isPositive(bid);
    const hasAsk = isPositive(ask);
    if (hasBid && hasAsk) return `bid ${amt(bid)} · ask ${amt(ask)}`;
    if (hasBid) return `bid ${amt(bid)}`;
    if (hasAsk) return `ask ${amt(ask)}`;
    return 'no open bid or ask';
}

function pricedRows(summary) {
    return (Array.isArray(summary.priced) ? summary.priced : []).map((row) => ({
        key: rowKey(row),
        coin: row.coin,
        tick1: row.tick1,
        tick2: row.tick2,
        sub: pricedSub(row),
        value: amt(row.price),
        unit: row.tick2,
    }));
}

function newestRows(summary) {
    return (Array.isArray(summary.newest) ? summary.newest : []).map((row) => {
        const traded = isPositive(row.price);
        return {
            key: rowKey(row),
            coin: row.coin,
            tick1: row.tick1,
            tick2: row.tick2,
            sub: `${CHAIN_LABELS[baseOf(row.coin)]} listing #${row.id}`,
            value: traded ? amt(row.price) : null,
            unit: traded ? row.tick2 : null,
            note: traded ? null : 'no trade yet',
        };
    });
}

export function PricedMarketsCard({ summary }) {
    if (summary == null) return null;

    return (
        <LandingCard
            className={styles.card}
            icon={Tag}
            title="Markets with a last price"
            window="all time"
        >
            <MarketPairList
                rows={pricedRows(summary)}
                emptyText="No market has a last price yet."
            />
        </LandingCard>
    );
}

export function NewestMarketsCard({ summary }) {
    if (summary == null) return null;

    const multipleChains = Array.isArray(summary.coins) && summary.coins.length > 1;
    const footnote = multipleChains
        ? 'Rows carry no created time, so newest means highest listing id on each chain.'
        : 'Rows carry no created time, so newest means highest listing id.';

    return (
        <LandingCard
            className={styles.card}
            icon={Sparkles}
            title="Newest markets"
            window={multipleChains ? 'newest per chain' : 'newest first'}
            note={footnote}
        >
            <MarketPairList
                rows={newestRows(summary)}
                emptyText="No market is listed yet."
            />
        </LandingCard>
    );
}
