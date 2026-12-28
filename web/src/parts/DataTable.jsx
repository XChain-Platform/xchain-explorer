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
import tableStyles from './dataTable.module.css';

function isNumeric(column) {
    return column.numeric === true || column.num === true || column.align === 'right';
}

function cellValue(row, column, columnIndex, rowIndex, context) {
    if (column.render) return column.render(row, rowIndex, context);
    if (Array.isArray(row)) return row[columnIndex];
    return row[column.key ?? column.id];
}

function cellClassName(column) {
    return [
        isNumeric(column) ? styles.numeric : '',
        column.wrap ? tableStyles.details : '',
        column.className || '',
    ].filter(Boolean).join(' ') || undefined;
}

export function DataTable({
    columns,
    rows,
    caption = null,
    rowKey = null,
    className = '',
    context = {},
    currentRow = null,
}) {
    return (
        <div className={styles.tableScroll}>
            <table className={`${styles.dataTable} ${tableStyles.fixed} ${className}`.trim()}>
                {caption ? <caption>{caption}</caption> : null}
                <colgroup>
                    {columns.map((column) => (
                        <col
                            className={column.className}
                            key={column.key ?? column.id ?? column.label}
                            style={column.width ? { width: column.width } : undefined}
                        />
                    ))}
                </colgroup>
                <thead>
                    <tr>
                        {columns.map((column) => (
                            <th
                                className={cellClassName(column)}
                                scope="col"
                                key={column.key ?? column.id ?? column.label}
                            >
                                {column.label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, rowIndex) => {
                        const key = typeof rowKey === 'function'
                            ? rowKey(row, rowIndex)
                            : rowKey && !Array.isArray(row) ? row[rowKey] : row.key ?? row.id ?? rowIndex;
                        const current = currentRow ? currentRow(row, rowIndex, context) : false;
                        return (
                            <tr
                                aria-current={current ? 'true' : undefined}
                                className={current ? tableStyles.current : undefined}
                                key={key}
                            >
                                {columns.map((column, columnIndex) => (
                                    <td
                                        className={cellClassName(column)}
                                        key={column.key ?? column.id ?? columnIndex}
                                    >
                                        {cellValue(row, column, columnIndex, rowIndex, context)}
                                    </td>
                                ))}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
