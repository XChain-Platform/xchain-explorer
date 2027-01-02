// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ArrowDown, ArrowUp } from 'lucide-react';

import { PageLink } from '../../links/FieldLink.jsx';
import { Card } from '../../parts/Card.jsx';
import { amt } from '../../parts/format.js';
import styles from './marketOrderBook.module.css';

const MAX_LEVELS = 6;

function decimalParts(value) {
    const [whole = '', fraction = ''] = String(value).split('.');
    return {
        whole: whole.replace(/^0+(?=\d)/, '') || '0',
        fraction: fraction.replace(/0+$/, ''),
    };
}

function compareDecimalStrings(left, right) {
    const a = decimalParts(left);
    const b = decimalParts(right);
    if (a.whole.length !== b.whole.length) return a.whole.length - b.whole.length;
    if (a.whole !== b.whole) return a.whole < b.whole ? -1 : 1;

    const length = Math.max(a.fraction.length, b.fraction.length);
    const aFraction = a.fraction.padEnd(length, '0');
    const bFraction = b.fraction.padEnd(length, '0');
    if (aFraction === bFraction) return 0;
    return aFraction < bFraction ? -1 : 1;
}

function visibleAsks(levels) {
    return [...levels]
        .sort((left, right) => compareDecimalStrings(left[0], right[0]))
        .slice(0, MAX_LEVELS)
        .reverse();
}

function visibleBids(levels) {
    return [...levels]
        .sort((left, right) => compareDecimalStrings(right[0], left[0]))
        .slice(0, MAX_LEVELS);
}

function Levels({ levels, side }) {
    return (
        <div className={styles.levels} role="list" aria-label={`${side} orders`}>
            {levels.map(([price, amount], index) => (
                <div
                    className={`${styles.level} ${styles[side]}`}
                    role="listitem"
                    key={`${price}-${amount}-${index}`}
                >
                    <span>{amt(price)}</span>
                    <span>{amt(amount)}</span>
                </div>
            ))}
        </div>
    );
}

function PriceDirection({ change }) {
    const numericChange = Number(change);
    if (numericChange > 0) {
        return <ArrowUp aria-label="Price increased" width="20" height="20" />;
    }
    if (numericChange < 0) {
        return <ArrowDown aria-label="Price decreased" width="20" height="20" />;
    }
    return null;
}

export function MarketOrderBook({ book, lastPrice, change, tick1, tick2, coin = null }) {
    const asks = book?.asks ?? [];
    const bids = book?.bids ?? [];
    const empty = asks.length === 0 && bids.length === 0;

    return (
        <Card title="ORDER BOOK" className={styles.card}>
            <div className={styles.head}>
                <span>Price (<PageLink kind="token" value={tick2} coin={coin}>{tick2}</PageLink>)</span>
                <span><PageLink kind="token" value={tick1} coin={coin}>{tick1}</PageLink></span>
            </div>
            {empty ? (
                <p className={styles.empty}>No open orders</p>
            ) : (
                <div className={styles.book}>
                    <Levels levels={visibleAsks(asks)} side="ask" />
                    <div className={styles.lastPrice} aria-label="Last price">
                        <PriceDirection change={change} />
                        <span>{amt(lastPrice)}</span>
                    </div>
                    <Levels levels={visibleBids(bids)} side="bid" />
                </div>
            )}
        </Card>
    );
}
