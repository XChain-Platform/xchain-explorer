// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import styles from './rankedList.module.css';

function RankedList({
    items,
    ariaLabel,
    emptyText = 'Nothing yet.',
    loading = false,
}) {
    if (loading) {
        return <p className={styles.status} aria-busy="true">Loading</p>;
    }
    if (items.length === 0) {
        return <p className={styles.status}>{emptyText}</p>;
    }

    return (
        <ol className={styles.list} aria-label={ariaLabel}>
            {items.map(({
                key,
                primary,
                secondary = null,
                extra = null,
                value = null,
            }, index) => (
                <li className={styles.row} key={key}>
                    <span className={styles.rank}>{index + 1}</span>
                    <span className={styles.body}>
                        <span className={styles.primary}>{primary}</span>
                        {secondary !== null ? (
                            <span className={styles.secondary}>{secondary}</span>
                        ) : null}
                        {extra !== null ? (
                            <span className={styles.extra}>{extra}</span>
                        ) : null}
                    </span>
                    {value !== null ? (
                        <strong className={styles.value}>{value}</strong>
                    ) : null}
                </li>
            ))}
        </ol>
    );
}

export { RankedList };
