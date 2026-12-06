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

function visibleSegments(segments) {
    return segments
        .map((segment) => ({ ...segment, numericValue: Number(segment.value) }))
        .filter((segment) => Number.isFinite(segment.numericValue) && segment.numericValue > 0);
}

export function SegmentBar({ segments, ariaLabel, legend = true }) {
    const shownSegments = visibleSegments(segments);
    const total = shownSegments.reduce((sum, segment) => sum + segment.numericValue, 0);

    return (
        <div className={styles.segmentBar}>
            <div className={styles.barTrack} role="img" aria-label={ariaLabel}>
                {shownSegments.map((segment) => (
                    <span
                        className={styles.barSegment}
                        data-segment={segment.key}
                        key={segment.key}
                        style={{
                            width: `${segment.numericValue / total * 100}%`,
                            background: segment.color,
                        }}
                        aria-hidden="true"
                    />
                ))}
            </div>
            {legend && shownSegments.length > 0 ? (
                <ul className={styles.segmentLegend} aria-label={`${ariaLabel} legend`}>
                    {shownSegments.map((segment) => (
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
            ) : null}
        </div>
    );
}
