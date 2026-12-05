// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { MarketChart } from '../../../src/templates/details/MarketChart.jsx';
import styles from '../../../src/templates/details/marketChart.module.css';

afterEach(cleanup);

const candles = [
    { time: 1, open: 10, high: 14, low: 9, close: 13, volume: 5 },
    { time: 2, open: 13, high: 15, low: 10, close: 11, volume: 8 },
    { time: 3, open: 11, high: 13, low: 10, close: 11, volume: 3 },
];

const points = [
    { time: 1, price: 10, volume: 5 },
    { time: 2, price: 14, volume: 8 },
    { time: 3, price: 12, volume: 3 },
];

const depth = {
    bids: [{ price: 9, total: 4 }, { price: 10, total: 2 }],
    asks: [{ price: 11, total: 1 }, { price: 12, total: 5 }],
};

function horizontalCoordinates(path) {
    return [...path.getAttribute('d').matchAll(/[MLH] (-?\d+(?:\.\d+)?)/g)]
        .map((match) => Number(match[1]));
}

describe('MarketChart SVG', () => {
    it('draws candle bodies, directions, wicks, and volume bars', () => {
        const view = render(<MarketChart mode="candles" candles={candles} />);
        const bodies = [...view.container.querySelectorAll(`.${styles.candleBody}`)];

        expect(screen.getByRole('img', { name: 'candles chart' })).toBeTruthy();
        expect(bodies).toHaveLength(3);
        expect(bodies.map((body) => body.classList.contains(styles.up))).toEqual([true, false, true]);
        expect(bodies.map((body) => body.classList.contains(styles.down))).toEqual([false, true, false]);
        expect(view.container.querySelectorAll(`.${styles.candleWick}`)).toHaveLength(3);
        expect(view.container.querySelectorAll(`.${styles.volumeBar}`)).toHaveLength(3);
    });

    it('draws a line without a filled price path', () => {
        const view = render(<MarketChart mode="line" points={points} />);

        expect(view.container.querySelectorAll(`polyline.${styles.line}`)).toHaveLength(1);
        expect(view.container.querySelector(`path.${styles.area}`)).toBeNull();
        expect(view.container.querySelectorAll(`.${styles.volumeBar}`)).toHaveLength(3);
    });

    it('draws a line over a filled area', () => {
        const view = render(<MarketChart mode="area" points={points} />);

        expect(view.container.querySelectorAll(`polyline.${styles.line}`)).toHaveLength(1);
        expect(view.container.querySelectorAll(`path.${styles.area}`)).toHaveLength(1);
        expect(view.container.querySelectorAll(`.${styles.volumeBar}`)).toHaveLength(3);
    });

    it('draws one bid area and one ask area', () => {
        const view = render(<MarketChart mode="depth" depth={depth} />);
        const bid = view.container.querySelector(`path.${styles.bidArea}`);
        const ask = view.container.querySelector(`path.${styles.askArea}`);

        expect(bid).toBeTruthy();
        expect(ask).toBeTruthy();
        expect(horizontalCoordinates(bid).every((coordinate) => coordinate <= 320)).toBe(true);
        expect(horizontalCoordinates(ask).every((coordinate) => coordinate >= 320)).toBe(true);
    });

    it.each([
        ['candles', { candles: [] }],
        ['line', { points: [] }],
        ['area', { points: [] }],
        ['depth', { depth: { bids: [], asks: [] } }],
    ])('shows an empty state without SVG for %s', (mode, data) => {
        const view = render(<MarketChart mode={mode} {...data} />);

        expect(screen.getByText('No trades yet')).toBeTruthy();
        expect(view.container.querySelector('svg')).toBeNull();
    });
});
