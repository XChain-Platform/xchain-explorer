// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import styles from './meterGrid.module.css';

function fillPercent(value, max) {
    if (max <= 0) return 0;
    return Math.min(100, Math.max(0, value / max * 100));
}

function MeterGrid({ items, color = 'var(--xc-accent-text)' }) {
    return (
        <div className={styles.grid}>
            {items.map((item) => (
                <div className={styles.item} key={item.key}>
                    <span className={styles.label}>{item.label}</span>
                    <span
                        className={styles.track}
                        role="meter"
                        aria-valuenow={item.value}
                        aria-valuemin={0}
                        aria-valuemax={item.max}
                        aria-label={item.label}
                    >
                        <span
                            className={styles.fill}
                            style={{
                                width: `${fillPercent(item.value, item.max)}%`,
                                backgroundColor: color,
                            }}
                        />
                    </span>
                    <span className={styles.sub}>{item.sub}</span>
                </div>
            ))}
        </div>
    );
}

export { MeterGrid };
