// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useRef, useState } from 'react';

import { bucketTrades, depthSeries, rangeWindow } from '../../pages/market/marketChartData.js';
import { Card } from '../../parts/Card.jsx';
import { MarketChart } from './MarketChart.jsx';
import styles from './marketChartCard.module.css';

const MODES = [
    ['candles', 'Candles'],
    ['line', 'Line'],
    ['area', 'Area'],
    ['depth', 'Depth'],
];
const RANGES = ['1D', '1W', '1M', '3M', '1Y', 'All'];

function cacheKey(endpoint, range, coin, tick1, tick2) {
    return [coin, tick1, tick2, endpoint, range].join('\u0000');
}

function timestampSeconds(value) {
    if (typeof value === 'number') return value;
    return Date.parse(value) / 1000;
}

function firstTradeSeconds(trades) {
    const times = (trades ?? [])
        .map(({ timestamp }) => timestampSeconds(timestamp))
        .filter(Number.isFinite);
    return times.length ? Math.min(...times) : 0;
}

function windowFor(range, now, trades = []) {
    return rangeWindow(range, now, firstTradeSeconds(trades));
}

function candlesFor(trades, range, now) {
    return bucketTrades(trades, windowFor(range, now, trades));
}

function pointsFor(response, tick, candles) {
    const series = response?.series?.find(({ source, asset }) => (
        source === 'dex' && asset === tick
    ));
    const volumes = new Map(candles.map(({ time, volume }) => [time, volume]));
    return (series?.points ?? []).map(({ t, price }) => ({
        time: t,
        price: Number(price),
        volume: volumes.get(t) ?? 0,
    }));
}

function ToggleGroup({ label, items, selected, onSelect }) {
    return (
        <div className={styles.toggles} role="group" aria-label={label}>
            {items.map(([value, text]) => (
                <button
                    className={styles.toggle}
                    type="button"
                    aria-pressed={selected === value}
                    onClick={() => onSelect(value)}
                    key={value}
                >
                    {text}
                </button>
            ))}
        </div>
    );
}

export function MarketChartCard({ coin, tick1, tick2, client, book, nowSeconds }) {
    const [mode, setMode] = useState('candles');
    const [range, setRange] = useState('1M');
    const [cache, setCache] = useState({});
    const [mountedAt] = useState(() => Math.floor(Date.now() / 1000));
    const requests = useRef(new Set());
    const mounted = useRef(true);
    const now = nowSeconds ?? mountedAt;
    const params = { COIN: coin, TICK1: tick1, TICK2: tick2 };
    const candleKey = cacheKey('marketHistory', range, coin, tick1, tick2);
    const endpoint = mode === 'candles'
        ? 'marketHistory'
        : mode === 'depth' ? 'marketOrderbook' : 'priceHistory';
    const endpointRange = endpoint === 'marketOrderbook' ? '' : range;
    const activeKey = cacheKey(endpoint, endpointRange, coin, tick1, tick2);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    useEffect(() => {
        if (mode === 'depth' && book !== undefined) return;
        if (Object.hasOwn(cache, activeKey) || requests.current.has(activeKey)) return;

        const trades = cache[candleKey]?.data ?? [];
        const window = windowFor(range, now, trades);
        let query = {};
        if (endpoint === 'marketHistory') query = { limit: 500 };
        if (endpoint === 'priceHistory') {
            query = {
                assets: tick1,
                quote: tick2,
                interval: window.interval,
                from: window.from,
                to: window.to,
            };
        }

        requests.current.add(activeKey);
        Promise.resolve()
            .then(() => client.read(endpoint, params, { query }))
            .then((response) => {
                if (!mounted.current) return;
                const value = endpoint === 'marketHistory'
                    ? { data: response?.data ?? [] }
                    : response ?? {};
                setCache((current) => ({ ...current, [activeKey]: value }));
            }, () => {
                if (mounted.current) {
                    setCache((current) => ({ ...current, [activeKey]: {} }));
                }
            })
            .finally(() => requests.current.delete(activeKey));
    }, [
        activeKey, book, cache, candleKey, client, endpoint, mode, now, range,
        tick1, tick2,
    ]);

    const candleRows = cache[candleKey]?.data ?? [];
    const candles = candlesFor(candleRows, range, now);
    const points = pointsFor(cache[activeKey], tick1, candles);
    const selectedBook = book !== undefined ? book : cache[activeKey];
    const depth = depthSeries(selectedBook);

    return (
        <Card className={styles.card}>
            <div className={styles.toolbar}>
                <ToggleGroup
                    label="Chart type"
                    items={MODES}
                    selected={mode}
                    onSelect={setMode}
                />
                <ToggleGroup
                    label="Chart range"
                    items={RANGES.map((item) => [item, item])}
                    selected={range}
                    onSelect={setRange}
                />
            </div>
            <MarketChart mode={mode} candles={candles} points={points} depth={depth} />
        </Card>
    );
}
