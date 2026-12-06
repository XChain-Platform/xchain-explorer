// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ChartNoAxesCombined } from 'lucide-react';
import { Tag } from '../../parts/Tag.jsx';
import { int } from '../../parts/format.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { SegmentBar } from '../../parts/landing/SegmentBar.jsx';
import styles from './actionMixCard.module.css';

function fillPercent(count, topCount) {
    const value = Number(count);
    const top = Number(topCount);
    if (!Number.isFinite(value) || !Number.isFinite(top) || top <= 0) return 2;
    return Math.max(2, Math.min(100, value / top * 100));
}

function segments(parts = []) {
    return parts.map((part) => ({
        key: part.coin,
        label: part.label,
        color: part.color,
        value: part.value,
    }));
}

export function ActionMixCard({ mix, series = [] }) {
    const rows = mix?.rows ?? [];
    const more = Number(mix?.more) || 0;

    return (
        <LandingCard
            icon={ChartNoAxesCombined}
            title="Action mix"
            window="last 30 days"
        >
            {mix === null ? <p className={styles.message}>Unavailable right now</p> : null}
            {mix !== null && rows.length === 0 ? (
                <p className={styles.message}>No actions in the last 30 days</p>
            ) : null}
            {rows.length > 0 ? (
                <ol className={styles.rows} aria-label="Action mix ranking">
                    {rows.map((row, index) => (
                        <li className={styles.row} key={row.action}>
                            <span className={styles.rank}>{index + 1}</span>
                            <Tag className={styles.action}>{row.action}</Tag>
                            <strong className={styles.count}>{int(row.count)}</strong>
                            <div className={styles.track}>
                                <div
                                    className={styles.fill}
                                    data-action-fill={row.action}
                                    style={{ width: `${fillPercent(row.count, rows[0].count)}%` }}
                                >
                                    <SegmentBar
                                        segments={segments(row.parts)}
                                        ariaLabel={`${row.action} by series`}
                                        legend={false}
                                    />
                                </div>
                            </div>
                        </li>
                    ))}
                </ol>
            ) : null}
            {rows.length > 0 && (series.length > 1 || more > 0) ? (
                <div className={styles.footer}>
                    {series.length > 1 ? (
                        <ul className={styles.legend} aria-label="Action mix legend">
                            {series.map((item) => (
                                <li className={styles.legendItem} key={item.key}>
                                    <span
                                        className={styles.swatch}
                                        style={{ background: item.color }}
                                        aria-hidden="true"
                                    />
                                    <span>{item.label}</span>
                                </li>
                            ))}
                        </ul>
                    ) : null}
                    {more > 0 ? (
                        <span className={styles.more}>
                            {int(more)} more {more === 1 ? 'type' : 'types'}
                        </span>
                    ) : null}
                </div>
            ) : null}
        </LandingCard>
    );
}
