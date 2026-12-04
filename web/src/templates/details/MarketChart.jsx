// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import styles from './marketChart.module.css';

const WIDTH = 640;
const HEIGHT = 320;
const SIDE = 16;
const PLOT_TOP = 16;
const PLOT_BOTTOM = 238;
const VOLUME_TOP = 260;
const VOLUME_BOTTOM = 304;

function number(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
}

function extent(values) {
    const minimum = Math.min(...values);
    const maximum = Math.max(...values);
    return minimum === maximum ? [minimum - 1, maximum + 1] : [minimum, maximum];
}

function scale(value, domain, range) {
    const ratio = (number(value) - domain[0]) / (domain[1] - domain[0]);
    return range[0] + ratio * (range[1] - range[0]);
}

function timePositions(items) {
    const domain = extent(items.map(({ time }) => number(time)));
    return items.map(({ time }) => scale(time, domain, [SIDE, WIDTH - SIDE]));
}

function volumeBars(items, positions, width) {
    const maximum = Math.max(...items.map(({ volume }) => number(volume)), 1);

    return items.map((item, index) => {
        const height = scale(item.volume, [0, maximum], [0, VOLUME_BOTTOM - VOLUME_TOP]);
        return (
            <rect
                key={`volume-${item.time}-${index}`}
                className={styles.volumeBar}
                x={positions[index] - width / 2}
                y={VOLUME_BOTTOM - height}
                width={width}
                height={height}
            />
        );
    });
}

function Candles({ candles }) {
    const positions = timePositions(candles);
    const prices = candles.flatMap(({ high, low }) => [number(high), number(low)]);
    const priceDomain = extent(prices);
    const slot = (WIDTH - SIDE * 2) / Math.max(candles.length, 1);
    const bodyWidth = Math.max(2, Math.min(18, slot * 0.56));
    const volumeWidth = Math.max(2, Math.min(20, slot * 0.68));

    return (
        <>
            {candles.map((candle, index) => {
                const open = scale(candle.open, priceDomain, [PLOT_BOTTOM, PLOT_TOP]);
                const close = scale(candle.close, priceDomain, [PLOT_BOTTOM, PLOT_TOP]);
                const rising = number(candle.close) >= number(candle.open);
                const direction = rising ? styles.up : styles.down;
                const bodyTop = Math.min(open, close);
                const bodyHeight = Math.max(2, Math.abs(close - open));

                return (
                    <g key={`candle-${candle.time}-${index}`}>
                        <line
                            className={`${styles.candleWick} ${direction}`}
                            x1={positions[index]}
                            x2={positions[index]}
                            y1={scale(candle.high, priceDomain, [PLOT_BOTTOM, PLOT_TOP])}
                            y2={scale(candle.low, priceDomain, [PLOT_BOTTOM, PLOT_TOP])}
                        />
                        <rect
                            className={`${styles.candleBody} ${direction}`}
                            x={positions[index] - bodyWidth / 2}
                            y={bodyTop}
                            width={bodyWidth}
                            height={bodyHeight}
                        />
                    </g>
                );
            })}
            {volumeBars(candles, positions, volumeWidth)}
        </>
    );
}

function PriceSeries({ mode, points }) {
    const positions = timePositions(points);
    const priceDomain = extent(points.map(({ price }) => number(price)));
    const coordinates = points.map((point, index) => (
        `${positions[index]},${scale(point.price, priceDomain, [PLOT_BOTTOM, PLOT_TOP])}`
    ));
    const volumeWidth = Math.max(2, Math.min(20, (WIDTH - SIDE * 2) / points.length * 0.68));
    const area = [
        `M ${positions[0]} ${PLOT_BOTTOM}`,
        ...coordinates.map((coordinate) => `L ${coordinate.replace(',', ' ')}`),
        `L ${positions.at(-1)} ${PLOT_BOTTOM}`,
        'Z',
    ].join(' ');

    return (
        <>
            {mode === 'area' ? <path className={styles.area} d={area} /> : null}
            <polyline className={styles.line} points={coordinates.join(' ')} />
            {volumeBars(points, positions, volumeWidth)}
        </>
    );
}

function depthPath(entries, priceDomain, priceRange, totalDomain) {
    const ordered = [...entries].sort((left, right) => number(left.price) - number(right.price));
    const points = ordered.map(({ price, total }) => ({
        x: scale(price, priceDomain, priceRange),
        y: scale(total, totalDomain, [PLOT_BOTTOM, PLOT_TOP]),
    }));
    const steps = [`M ${points[0].x} ${PLOT_BOTTOM}`, `L ${points[0].x} ${points[0].y}`];

    for (let index = 1; index < points.length; index += 1) {
        steps.push(`H ${points[index].x}`, `V ${points[index].y}`);
    }
    steps.push(`L ${points.at(-1).x} ${PLOT_BOTTOM}`, 'Z');
    return steps.join(' ');
}

function Depth({ depth }) {
    const bids = depth.bids ?? [];
    const asks = depth.asks ?? [];
    const bestBid = Math.max(...bids.map(({ price }) => number(price)));
    const bestAsk = Math.min(...asks.map(({ price }) => number(price)));
    const middle = bids.length && asks.length
        ? (bestBid + bestAsk) / 2
        : bids.length ? bestBid : bestAsk;
    const minimum = Math.min(...bids.map(({ price }) => number(price)), middle - 1);
    const maximum = Math.max(...asks.map(({ price }) => number(price)), middle + 1);
    const leftDomain = extent([minimum, middle]);
    const rightDomain = extent([middle, maximum]);
    const totalDomain = [0, Math.max(
        ...bids.map(({ total }) => number(total)),
        ...asks.map(({ total }) => number(total)),
        1,
    )];

    return (
        <>
            {bids.length ? (
                <path
                    className={styles.bidArea}
                    d={depthPath(bids, leftDomain, [SIDE, WIDTH / 2], totalDomain)}
                />
            ) : null}
            {asks.length ? (
                <path
                    className={styles.askArea}
                    d={depthPath(asks, rightDomain, [WIDTH / 2, WIDTH - SIDE], totalDomain)}
                />
            ) : null}
        </>
    );
}

function isEmpty(mode, candles, points, depth) {
    if (mode === 'candles') return !candles?.length;
    if (mode === 'line' || mode === 'area') return !points?.length;
    if (mode === 'depth') return !depth?.bids?.length && !depth?.asks?.length;
    return true;
}

export function MarketChart({ mode, candles = [], points = [], depth = {} }) {
    if (isEmpty(mode, candles, points, depth)) {
        return <p className={styles.empty}>No trades yet</p>;
    }

    return (
        <svg
            className={styles.chart}
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            role="img"
            aria-label={`${mode} chart`}
        >
            {mode === 'candles' ? <Candles candles={candles} /> : null}
            {mode === 'line' || mode === 'area' ? <PriceSeries mode={mode} points={points} /> : null}
            {mode === 'depth' ? <Depth depth={depth} /> : null}
        </svg>
    );
}
