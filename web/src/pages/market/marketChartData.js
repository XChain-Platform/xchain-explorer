/*********************************************************************
 *
 * Copyright (c) 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *********************************************************************/

const DAY_SECONDS = 24 * 60 * 60;
const MAX_BUCKETS = 1000;
const INTERVAL_SECONDS = {
    hour: 60 * 60,
    day: DAY_SECONDS,
};
const RANGE_DAYS = {
    '1D': 1,
    '1W': 7,
    '1M': 30,
    '3M': 90,
    '1Y': 365,
};

export function rangeWindow(range, nowSeconds, firstTradeSeconds) {
    if (range === 'All') {
        const oldestBucket = (
            Math.floor(nowSeconds / DAY_SECONDS) - (MAX_BUCKETS - 1)
        ) * DAY_SECONDS;
        return {
            interval: 'day',
            from: Math.max(firstTradeSeconds, oldestBucket),
            to: nowSeconds,
        };
    }

    const days = RANGE_DAYS[range];
    if (days === undefined) throw new Error(`Unknown market chart range: ${range}`);

    return {
        interval: days <= 7 ? 'hour' : 'day',
        from: nowSeconds - days * DAY_SECONDS,
        to: nowSeconds,
    };
}

function tradeTime(timestamp) {
    return typeof timestamp === 'number' ? timestamp : Date.parse(timestamp) / 1000;
}

export function bucketTrades(trades, window) {
    const intervalSeconds = INTERVAL_SECONDS[window.interval];
    if (!intervalSeconds) throw new Error(`Unknown market chart interval: ${window.interval}`);

    const ordered = (trades ?? [])
        .map((trade, order) => ({ ...trade, order, timestamp: tradeTime(trade.timestamp) }))
        .filter(({ timestamp }) => (
            Number.isFinite(timestamp) && timestamp >= window.from && timestamp <= window.to
        ))
        .sort((left, right) => (
            left.timestamp - right.timestamp
            || Number(left.block_index) - Number(right.block_index)
            || left.order - right.order
        ));

    const buckets = new Map();
    ordered.forEach((trade) => {
        const time = Math.floor(trade.timestamp / intervalSeconds) * intervalSeconds;
        const price = Number(trade.price);
        const amount = Number(trade.amount);
        const candle = buckets.get(time);
        if (candle) {
            candle.high = Math.max(candle.high, price);
            candle.low = Math.min(candle.low, price);
            candle.close = price;
            candle.volume += amount;
        } else {
            buckets.set(time, {
                time,
                open: price,
                high: price,
                low: price,
                close: price,
                volume: amount,
            });
        }
    });

    return [...buckets.values()];
}

function cumulativeLevels(levels) {
    let total = 0;
    return (levels ?? []).map(([price, amount]) => {
        total += Number(amount);
        return { price: Number(price), total };
    });
}

export function depthSeries(book = {}) {
    const source = book ?? {};
    return {
        bids: cumulativeLevels(source.bids),
        asks: cumulativeLevels(source.asks),
    };
}
