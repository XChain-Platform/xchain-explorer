// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import styles from './proportion.module.css';

const CENTER = 75;
const RADIUS = 63;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const ARC_GAP = 2;

function visibleSegments(segments) {
    return segments
        .map((segment) => ({ ...segment, numericValue: Number(segment.value) }))
        .filter((segment) => Number.isFinite(segment.numericValue) && segment.numericValue > 0);
}

function Legend({ segments, className, ariaLabel }) {
    if (segments.length === 0) return null;

    return (
        <ul className={className} aria-label={`${ariaLabel} legend`}>
            {segments.map((segment) => (
                <li className={styles.legendItem} key={segment.key}>
                    <span
                        className={styles.legendSwatch}
                        style={{ background: segment.color }}
                        aria-hidden="true"
                    />
                    <span>{segment.label}</span>
                    <strong className={styles.legendValue}>{segment.value}</strong>
                </li>
            ))}
        </ul>
    );
}

export function DonutChart({
    segments,
    centerValue,
    centerLabel,
    ariaLabel,
    legend = true,
}) {
    const shownSegments = visibleSegments(segments);
    const total = shownSegments.reduce((sum, segment) => sum + segment.numericValue, 0);
    const gap = shownSegments.length > 1 ? ARC_GAP : 0;
    let offset = 0;

    return (
        <div className={styles.donut}>
            <svg
                className={styles.donutSvg}
                viewBox="0 0 150 150"
                role="img"
                aria-label={ariaLabel}
            >
                <g transform={`rotate(-90 ${CENTER} ${CENTER})`} aria-hidden="true">
                    {shownSegments.map((segment) => {
                        const length = CIRCUMFERENCE * segment.numericValue / total;
                        const visibleLength = length - Math.min(gap, length / 2);
                        const dashOffset = -offset;
                        offset += length;
                        return (
                            <circle
                                key={segment.key}
                                data-segment={segment.key}
                                cx={CENTER}
                                cy={CENTER}
                                r={RADIUS}
                                fill="none"
                                stroke={segment.color}
                                strokeWidth="18"
                                strokeDasharray={`${visibleLength} ${CIRCUMFERENCE - visibleLength}`}
                                strokeDashoffset={dashOffset}
                            />
                        );
                    })}
                </g>
                <text
                    className={styles.donutValue}
                    x={CENTER}
                    y="77"
                    textAnchor="middle"
                >
                    {centerValue}
                </text>
                <text
                    className={styles.donutLabel}
                    x={CENTER}
                    y="95"
                    textAnchor="middle"
                >
                    {centerLabel}
                </text>
            </svg>
            {legend ? (
                <Legend
                    segments={shownSegments}
                    className={styles.donutLegend}
                    ariaLabel={ariaLabel}
                />
            ) : null}
        </div>
    );
}
