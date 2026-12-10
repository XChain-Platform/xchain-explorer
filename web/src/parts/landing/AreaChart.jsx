// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import styles from './areaChart.module.css';

const WIDTH = 100;

export function areaPath(points, width, height) {
    const values = points.map(({ value }) => value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const flat = max === min;
    const coordinates = points.map(({ value }, index) => {
        const x = points.length === 1 ? 0 : index * width / (points.length - 1);
        const y = flat ? height / 2 : (max - value) / (max - min) * height;
        return `${x},${y}`;
    });
    const line = coordinates.join(' ');
    const area = [`0,${height}`, ...coordinates, `${width},${height}`].join(' ');

    return { line, area, min, max };
}

function ValueLabels({ min, max, formatValue }) {
    if (min === max) {
        return (
            <div className={`${styles.valueLabels} ${styles.singleValue}`}>
                <span>{formatValue(max)}</span>
            </div>
        );
    }

    return (
        <div className={styles.valueLabels}>
            <span>{formatValue(max)}</span>
            <span>{formatValue((max + min) / 2)}</span>
            <span>{formatValue(min)}</span>
        </div>
    );
}

export function AreaChart({
    points,
    tone = 'flat',
    height = 96,
    formatValue = String,
    formatTime = String,
    ariaLabel,
    emptyText = 'No data yet',
}) {
    if (points.length < 2) return <p className={styles.empty}>{emptyText}</p>;

    const { line, area, min, max } = areaPath(points, WIDTH, height);
    const toneClass = styles[tone] ?? styles.flat;

    return (
        <div className={styles.root}>
            <div className={styles.chartGrid}>
                <ValueLabels min={min} max={max} formatValue={formatValue} />
                <svg
                    className={`${styles.chart} ${toneClass}`}
                    viewBox={`0 0 ${WIDTH} ${height}`}
                    preserveAspectRatio="none"
                    role="img"
                    aria-label={ariaLabel}
                    style={{ height }}
                >
                    <g className={styles.guides} aria-hidden="true">
                        <line x1="0" x2={WIDTH} y1="0" y2="0" />
                        <line x1="0" x2={WIDTH} y1={height / 2} y2={height / 2} />
                        <line x1="0" x2={WIDTH} y1={height} y2={height} />
                    </g>
                    <polygon className={styles.area} points={area} />
                    <polyline className={styles.line} points={line} />
                </svg>
                <div className={styles.times}>
                    <span>{formatTime(points[0].t)}</span>
                    <span>{formatTime(points.at(-1).t)}</span>
                </div>
            </div>
        </div>
    );
}
