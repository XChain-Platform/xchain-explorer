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

import { NO_STATUS } from './actionStatus.js';
import { feeKind, feeLabel } from '../tx/txCards.js';

import { decodedActionRow } from '../mempool/decodedAction.js';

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
    'linked_tokens',
    'linked_tokens_more',
]);

const INTERNAL_SUMMARY_FIELDS = new Set([
    'compact',
    'leg_count',
    'leg_total',
    'member_count',
    'mixed_tokens',
]);

const NESTED_SECTION_META = Object.freeze({
    actions: ['Batch actions', 'actions'],
    emissions: ['Emissions', 'emissions'],
    sections: ['Sections', 'sections'],
    signers: ['Signers', 'signers'],
    signatures: ['Signatures', 'signatures'],
    airdrops: ['Airdrops', 'airdrops'],
    outcome_labels: ['Outcome labels', 'outcome-labels'],
});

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

// Counts recipients from the server's figure, or from the rows of an older answer.
export function recipientCount(action) {
    return Number(action?.counts?.sends ?? action?.sends?.length) || 0;
}

// Sums up a send to several recipients, in the shape the waiting page reads.
export function recipientSummary(action) {
    const total = recipientCount(action);
    if (total < 2) return null;
    const sums = action.totals?.sends ?? [];
    return {
        action: action.action,
        recipient_count: total,
        ...(sums.length === 1 ? { recipient_total: sums[0].amount, recipient_tick: sums[0].tick } : {}),
    };
}

// Orders the header as the waiting transaction's header is ordered.
export function actionHeader(action, summary = []) {
    const status = action?.status_reason ?? action?.status ?? NO_STATUS;
    const left = [
        { label: 'Status', kind: 'status', value: status },
        { label: 'Block', kind: 'int', value: action?.block_index },
        { label: 'Time', kind: 'time', value: action?.timestamp },
        { label: 'Source', kind: 'address', value: action?.source },
    ].filter(row => hasValue(row.value));
    const emittedBy = emittedByText(action?.emitted_by);
    const right = [
        ...summary,
        { label: 'Action', kind: 'text', value: action?.action },
        decodedActionRow(action?.tx_data ?? action?.tx_data_preview),
        { label: 'Transaction', kind: 'hash', value: action?.tx_hash },
        { label: 'Action index', kind: 'int', value: action?.action_index },
        { label: 'Emitted by', kind: 'emittedBy', value: emittedBy, by: action?.emitted_by },
    ].filter(row => hasValue(row.value));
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
            name: key,
        }));
}

export function detailRows(action) {
    return Object.entries(action ?? {})
        .filter(([key, value]) => (
            !HEADER_FIELDS.has(key)
            && !TAB_FIELDS.has(key)
            && key !== 'tx_data'
            && key !== 'tx_data_preview'
            && key !== 'tx_data_length'
            && key !== 'counts'
            && key !== 'totals'
            && key !== 'legacy'
            && key !== 'runtime'
            && !INTERNAL_SUMMARY_FIELDS.has(key)
            && hasValue(value)
            && ['string', 'number', 'boolean'].includes(typeof value)
        ))
        .map(([key, value]) => ({
            label: fieldLabel(key, action.action),
            kind: key === 'tx_data' ? 'mono' : 'text',
            value,
            name: key,
        }));
}

function hasNestedValue(value) {
    if (Array.isArray(value)) return value.length > 0;
    return value !== null && typeof value === 'object' && Object.keys(value).length > 0;
}

function genericColumns(rows) {
    const keys = [];
    const seen = new Set();
    for (const row of rows) {
        for (const key of Object.keys(row)) {
            if (seen.has(key)) continue;
            seen.add(key);
            keys.push(key);
        }
    }
    return keys.map(key => ({ key, label: fieldLabel(key) }));
}

function typedRows(key, value) {
    if (key === 'actions') {
        return value.map(member => ({ ...member, details: member?.summary }));
    }
    if (key === 'emissions') {
        return value.map((row, index) => ({ ...row, row_number: index + 1 }));
    }
    if (key === 'signers' || key === 'signatures') {
        return value.map(row => (row !== null && typeof row === 'object'
            ? { ...row, signature: row?.signature ?? row?.sig }
            : { signature: row }));
    }
    if (key === 'airdrops') {
        return value.map((row, index) => ({ ...row, row_number: index + 1 }));
    }
    if (key === 'outcome_labels') {
        return value.map((label, index) => ({ outcome: index, label }));
    }
    return value;
}

function nestedSection(key, value) {
    const meta = NESTED_SECTION_META[key];
    if (meta) {
        const rows = Array.isArray(value) ? typedRows(key, value) : [value];
        return { key, title: meta[0], kind: meta[1], rows };
    }
    if (Array.isArray(value)
        && value.every(row => row !== null && typeof row === 'object' && !Array.isArray(row))) {
        return {
            key,
            title: fieldLabel(key),
            kind: 'generic-table',
            rows: value,
            columns: genericColumns(value),
        };
    }
    return { key, title: fieldLabel(key), kind: 'json', value };
}

export function nestedSections(action) {
    return Object.entries(action ?? {})
        .filter(([key, value]) => (
            !HEADER_FIELDS.has(key)
            && !TAB_FIELDS.has(key)
            && !['counts', 'totals', 'tx_data', 'tx_data_preview', 'tx_data_length', 'compact', 'legacy'].includes(key)
            && key !== 'runtime'
            && hasNestedValue(value)
        ))
        .map(([key, value]) => nestedSection(key, value));
}
