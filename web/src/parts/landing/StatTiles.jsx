// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import styles from './statTiles.module.css';

export function StatTiles({
    items,
    selectedKey = null,
    onSelect = null,
    ariaLabel,
}) {
    const columnCount = Math.min(items.length, 4);
    const groupClassName = [styles.tiles, styles[`columns${columnCount}`]]
        .filter(Boolean)
        .join(' ');

    return (
        <div className={groupClassName} role="group" aria-label={ariaLabel}>
            {items.map((item) => {
                const selected = item.key === selectedKey;
                const className = `${styles.tile}${selected ? ` ${styles.selected}` : ''}`;
                const content = (
                    <>
                        <strong className={styles.value}>{item.value}</strong>
                        <span className={styles.label}>{item.label}</span>
                    </>
                );

                return onSelect ? (
                    <button
                        className={className}
                        type="button"
                        aria-pressed={selected}
                        key={item.key}
                        onClick={() => onSelect(item.key)}
                    >
                        {content}
                    </button>
                ) : (
                    <div className={className} key={item.key}>
                        {content}
                    </div>
                );
            })}
        </div>
    );
}
