// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import styles from './parts.module.css';

function rowParts(row) {
    if (Array.isArray(row)) return { label: row[0], value: row[1], key: row[0] };
    return row;
}

export function SheetRows({ rows = [], children = null, className = '' }) {
    return (
        <dl className={`${styles.sheetRows} ${className}`.trim()}>
            {rows.map((rawRow, index) => {
                const row = rowParts(rawRow);
                return (
                    <div className={styles.sheetRow} key={row.key ?? index}>
                        <dt className={styles.sheetLabel}>{row.label}</dt>
                        <dd className={styles.sheetValue}>{row.value}</dd>
                    </div>
                );
            })}
            {children}
        </dl>
    );
}
