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

import { feeKind, feeLabel } from '../tx/txCards.js';

const HEADER_FIELDS = new Set([
    'action',
    'action_index',
    'status',
    'status_reason',
    'block_index',
    'timestamp',
    'tx_hash',
    'source',
    'emitted_by',
]);

const TAB_FIELDS = new Set([
    'credits',
    'debits',
    'escrows',
    'fee',
    'sends',
]);

function hasValue(value) {
    return value !== null && value !== undefined;
}

function fieldLabel(key, action) {
    if (key === 'coin' && action === 'MESSAGE') return 'Recipient network';
    const phrase = key.replaceAll('_', ' ');
    return phrase.charAt(0).toUpperCase() + phrase.slice(1);
}

export function actionTitle(action) {
    if (!hasValue(action?.action) || !hasValue(action?.action_index)) {
        return '';
    }

    return `${action.action} ${action.action_index}`;
}

export function emittedByText(emittedBy) {
    if (!hasValue(emittedBy?.execution_index)) return null;

    const execution = `EXECUTE ${emittedBy.execution_index}`;
    if (!hasValue(emittedBy.contract_index)) return execution;

    return `${execution} on contract ${emittedBy.contract_index}`;
}

export function actionHeader(action) {
    const status = action?.status_reason ?? action?.status ?? 'valid';
    const left = [
        { label: 'Action', kind: 'text', value: action?.action },
        { label: 'Action index', kind: 'int', value: action?.action_index },
        { label: 'Status', kind: 'status', value: status },
        { label: 'Block', kind: 'int', value: action?.block_index },
        { label: 'Time', kind: 'time', value: action?.timestamp },
    ].filter(row => hasValue(row.value));
    const right = [
        { label: 'Transaction', kind: 'hash', value: action?.tx_hash },
        { label: 'Source', kind: 'address', value: action?.source },
    ].filter(row => hasValue(row.value));
    const emittedBy = emittedByText(action?.emitted_by);

    if (emittedBy !== null) {
        right.push({ label: 'Emitted by', kind: 'text', value: emittedBy });
    }
    if (hasValue(action?.fee?.amount)) {
        right.push({
            label: 'Fee',
            kind: 'fee',
            value: { amount: action.fee.amount, tick: action.fee.tick },
        });
    }

    return { left, right };
}

export function balanceRows(list) {
    return (list ?? []).map(({ address, tick, amount }) => ({
        address,
        tick,
        amount,
    }));
}

export function feeRows(fee) {
    return Object.entries(fee ?? {})
        .filter(([, value]) => hasValue(value))
        .map(([key, value]) => ({
            label: feeLabel(key),
            kind: feeKind(key),
            value,
        }));
}

export function detailRows(action) {
    return Object.entries(action ?? {})
        .filter(([key, value]) => (
            !HEADER_FIELDS.has(key)
            && !TAB_FIELDS.has(key)
            && key !== 'runtime'
            && hasValue(value)
            && ['string', 'number', 'boolean'].includes(typeof value)
        ))
        .map(([key, value]) => ({
            label: fieldLabel(key, action.action),
            kind: key === 'tx_data' ? 'mono' : 'text',
            value,
        }));
}
