// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';
import { chainDescriptor } from '../shell/SearchResults.jsx';
import styles from './multiChainColumns.module.css';

export function multiChainColumns(columns) {
    const blockIndex = columns.findIndex((column) => column.label === 'Block');
    const badgeIndex = blockIndex === -1 ? 0 : blockIndex;

    return columns.map((column, columnIndex) => ({
        ...column,
        render(row, index, context = {}) {
            if (!row.coin) return column.render(row, index, context);

            const output = column.render(row, index, { ...context, coin: row.coin });
            if (columnIndex !== badgeIndex) return output;
            return (
                <span className={styles.chainCell}>
                    <ChainBadge descriptor={chainDescriptor(row.coin)} size="sm" />
                    {output}
                </span>
            );
        },
    }));
}
