// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

function present(value) {
    return value !== null && value !== undefined && value !== '';
}

function recipientCount(row, returned) {
    const count = Number(row.legs_total);
    return Number.isSafeInteger(count) && count > 0 ? count : returned;
}

function senderSummary(row, returned) {
    const count = recipientCount(row, returned);
    if (count < 2) return row;
    const mixed = row.mixed_tokens === true || Number(row.mixed_tokens) === 1;
    return {
        ...row,
        _send_recipient_count: count,
        amount: mixed || !present(row.leg_total) ? null : row.leg_total,
        destination: null,
        tick: mixed ? null : row.tick,
    };
}

function receivedSummary(rows) {
    const first = rows[0];
    const count = recipientCount(first, rows.length);
    if (count < 2) return first;
    const mixed = first.mixed_tokens === true || Number(first.mixed_tokens) === 1;
    if (mixed || !present(first.leg_total)) return rows;
    return [{ ...first, amount: first.leg_total }];
}

export function sendRows(rows, address = null) {
    const grouped = new Map();
    rows.forEach((row) => {
        const key = row.action_index ?? Symbol();
        const current = grouped.get(key) ?? [];
        current.push(row);
        grouped.set(key, current);
    });

    return [...grouped.values()].flatMap((group) => {
        const first = group[0];
        const sentByAddress = address === null || String(first.source) === String(address);
        return sentByAddress ? [senderSummary(first, group.length)] : receivedSummary(group);
    });
}
