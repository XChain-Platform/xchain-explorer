// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Card } from '../Card.jsx';
import styles from './barChart.module.css';

const WIDTH = 640;
const PLOT_LEFT = 40;
const PLOT_RIGHT = 8;
const PLOT_TOP = 18;
const PLOT_BOTTOM_SPACE = 24;
const SLOT_GAP = 8;
// The room a date under the axis and a number above a bar need.
const AXIS_LABEL_MIN = 44;
const VALUE_LABEL_MIN = 14;

function numericValue(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function niceStep(maximum) {
    const roughStep = maximum / 3;
    const magnitude = 10 ** Math.floor(Math.log10(roughStep));
    const normalized = roughStep / magnitude;

    if (normalized <= 1) return magnitude;
    if (normalized <= 2) return 2 * magnitude;
    if (normalized <= 5) return 5 * magnitude;
    return 10 * magnitude;
}

function scaleDetails(maximum) {
    const step = niceStep(maximum);
    const steps = Math.ceil(maximum / step);
    return {
        maximum: step * steps,
        ticks: Array.from({ length: steps + 1 }, (_, index) => index * step),
    };
}

function formatNumber(value) {
    return Number.isInteger(value) ? String(value) : String(Number(value.toPrecision(3)));
}

function BarChart({
    bars = [],
    series = [],
    height = 140,
    valueLabels = true,
    tickEvery = 1,
    legend = true,
    layout = 'stacked',
    ariaLabel = 'Bar chart',
    emptyText = 'No data yet',
}) {
    const grouped = layout === 'grouped';
    const chartHeight = Math.max(80, numericValue(height) || 140);
    const plotBottom = chartHeight - PLOT_BOTTOM_SPACE;
    const plotHeight = plotBottom - PLOT_TOP;
    const normalizedBars = bars.map((bar) => {
        const values = series.map((item) => numericValue(bar.values?.[item.key]));
        return { ...bar, values, total: values.reduce((sum, value) => sum + value, 0) };
    });
    const maximum = grouped
        ? Math.max(0, ...normalizedBars.flatMap((bar) => bar.values))
        : Math.max(0, ...normalizedBars.map((bar) => bar.total));

    if (maximum === 0) {
        return (
            <Card className={styles.card}>
                <p className={styles.empty}>{emptyText}</p>
            </Card>
        );
    }

    const scale = scaleDetails(maximum);
    const plotWidth = WIDTH - PLOT_LEFT - PLOT_RIGHT;
    const slotWidth = plotWidth / normalizedBars.length;
    // Narrows the gap of many bars, so that all of them stay inside the plot.
    const slotContentWidth = Math.max(slotWidth - SLOT_GAP, slotWidth * 0.4);
    const barWidth = Math.min(28, slotContentWidth);
    const groupWidth = Math.min(64, slotContentWidth);
    const groupedGap = series.length > 1
        ? Math.min(4, groupWidth / (series.length * 3))
        : 0;
    const groupedBarWidth = series.length > 0
        ? (groupWidth - groupedGap * (series.length - 1)) / series.length
        : groupWidth;
    const labelInterval = Math.max(
        1, Math.floor(numericValue(tickEvery) || 1), Math.ceil(AXIS_LABEL_MIN / slotWidth),
    );
    const showValues = valueLabels && slotWidth >= VALUE_LABEL_MIN;
    const yPosition = (value) => plotBottom - value / scale.maximum * plotHeight;

    return (
        <Card className={styles.card}>
            <svg
                className={styles.chart}
                role="img"
                aria-label={ariaLabel}
                viewBox={`0 0 ${WIDTH} ${chartHeight}`}
            >
                <g className={styles.grid} aria-hidden="true">
                    {scale.ticks.map((tick) => {
                        const y = yPosition(tick);
                        return (
                            <g key={tick}>
                                <line x1={PLOT_LEFT} x2={WIDTH - PLOT_RIGHT} y1={y} y2={y} />
                                <text x={PLOT_LEFT - 8} y={y + 4} textAnchor="end">
                                    {formatNumber(tick)}
                                </text>
                            </g>
                        );
                    })}
                </g>
                {normalizedBars.map((bar, barIndex) => {
                    const renderedWidth = grouped ? groupWidth : barWidth;
                    const x = PLOT_LEFT + slotWidth * barIndex + (slotWidth - renderedWidth) / 2;
                    const center = x + renderedWidth / 2;
                    let cumulative = 0;
                    const title = series.map((item, seriesIndex) => (
                        `${formatNumber(bar.values[seriesIndex])} ${item.label.toLocaleLowerCase()}`
                    )).join(', ');

                    return (
                        <g key={bar.key} data-bar-key={bar.key}>
                            <title>{`${bar.label}: ${title}`}</title>
                            {series.map((item, seriesIndex) => {
                                const value = bar.values[seriesIndex];
                                const segmentHeight = value / scale.maximum * plotHeight;
                                if (grouped) {
                                    const groupedX = x + seriesIndex * (groupedBarWidth + groupedGap);
                                    return (
                                        <rect
                                            key={item.key}
                                            data-series-key={item.key}
                                            x={groupedX}
                                            y={yPosition(value)}
                                            width={groupedBarWidth}
                                            height={segmentHeight}
                                            rx="2"
                                            fill={item.color}
                                        />
                                    );
                                }
                                cumulative += value;
                                if (value === 0) return null;
                                return (
                                    <rect
                                        key={item.key}
                                        data-series-key={item.key}
                                        x={x}
                                        y={yPosition(cumulative)}
                                        width={barWidth}
                                        height={segmentHeight}
                                        rx="2"
                                        fill={item.color}
                                    />
                                );
                            })}
                            {grouped && showValues ? series.map((item, seriesIndex) => {
                                const value = bar.values[seriesIndex];
                                if (value === 0) return null;
                                const groupedX = x + seriesIndex * (groupedBarWidth + groupedGap);
                                return (
                                    <text
                                        key={item.key}
                                        className={styles.valueLabel}
                                        data-value={value}
                                        x={groupedX + groupedBarWidth / 2}
                                        y={Math.max(10, yPosition(value) - 5)}
                                        textAnchor="middle"
                                    >
                                        {formatNumber(value)}
                                    </text>
                                );
                            }) : null}
                            {!grouped && showValues && bar.total > 0 ? (
                                <text
                                    className={styles.valueLabel}
                                    data-total={bar.total}
                                    x={center}
                                    y={Math.max(10, yPosition(bar.total) - 5)}
                                    textAnchor="middle"
                                >
                                    {formatNumber(bar.total)}
                                </text>
                            ) : null}
                            {barIndex % labelInterval === 0 ? (
                                <text
                                    className={styles.axisLabel}
                                    data-tick-index={barIndex}
                                    x={center}
                                    y={chartHeight - 4}
                                    textAnchor="middle"
                                >
                                    {bar.label}
                                </text>
                            ) : null}
                        </g>
                    );
                })}
            </svg>
            {legend ? (
                <ul className={styles.legend} aria-label="Chart legend">
                    {series.map((item) => (
                        <li key={item.key}>
                            <span
                                className={styles.legendSquare}
                                style={{ backgroundColor: item.color }}
                                aria-hidden="true"
                            />
                            <span>{item.label}</span>
                        </li>
                    ))}
                </ul>
            ) : null}
        </Card>
    );
}

export { BarChart };
