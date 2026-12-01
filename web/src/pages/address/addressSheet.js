/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

function valueOrNull(value) {
    return value === undefined ? null : value;
}

export function addressSheet(info, historyFirst) {
    const balances = info?.balances;
    const estimatedValue = info?.estimated_value;
    const utxos = info?.utxos;
    const addressType = typeof info?.type === 'string'
        ? info.type.toUpperCase()
        : null;
    const lastActivity = historyFirst == null
        ? null
        : {
            block: valueOrNull(historyFirst.block_index),
            timestamp: valueOrNull(historyFirst.timestamp),
        };

    return {
        left: [
            { label: 'Blockchain', kind: 'chain', value: null },
            {
                label: 'Confirmed balance',
                kind: 'coin',
                value: valueOrNull(balances?.confirmed),
            },
            {
                label: 'Pending',
                kind: 'coin',
                value: valueOrNull(balances?.pending),
            },
            {
                label: 'Estimated value',
                kind: 'coin',
                value: valueOrNull(estimatedValue?.btc),
            },
        ],
        right: [
            {
                label: 'Total received',
                kind: 'coin',
                value: valueOrNull(balances?.received),
            },
            {
                label: 'Confirmed UTXOs',
                kind: 'int',
                value: valueOrNull(utxos?.confirmed),
            },
            { label: 'Address type', kind: 'text', value: addressType },
            { label: 'Last activity', kind: 'activity', value: lastActivity },
        ],
    };
}

export function shareOfSupply(amount, supply) {
    const numericAmount = Number(amount);
    const numericSupply = Number(supply);

    if (!Number.isFinite(numericAmount)
        || !Number.isFinite(numericSupply)
        || numericSupply === 0) {
        return '0.00';
    }

    const percent = numericAmount / numericSupply * 100;
    return Math.min(100, Math.max(0, percent)).toFixed(2);
}
