// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

function decimalParts(value) {
    const match = String(value ?? '0').match(/^(-?)(\d+)(?:\.(\d+))?$/);
    if (!match) return { digits: 0n, scale: 0 };
    const fraction = match[3] ?? '';
    const sign = match[1] === '-' ? -1n : 1n;
    return { digits: sign * BigInt(`${match[2]}${fraction}`), scale: fraction.length };
}

function scaled(parts, scale) {
    return parts.digits * (10n ** BigInt(scale - parts.scale));
}

export function pendingNet(total) {
    const credit = decimalParts(total?.credit);
    const debit = decimalParts(total?.debit);
    const scale = Math.max(credit.scale, debit.scale);
    const value = scaled(credit, scale) - scaled(debit, scale);
    if (value === 0n) return '0';
    const negative = value < 0n;
    const absolute = String(negative ? -value : value).padStart(scale + 1, '0');
    const integer = scale === 0 ? absolute : absolute.slice(0, -scale);
    const fraction = scale === 0 ? '' : absolute.slice(-scale).replace(/0+$/, '');
    return `${negative ? '-' : ''}${integer}${fraction ? `.${fraction}` : ''}`;
}

export function pendingByTick(pending) {
    return new Map((pending?.totals ?? []).map((total) => [
        String(total.tick),
        pendingNet(total),
    ]).filter(([, amount]) => amount !== '0'));
}

export function balancesWithPending(balances, totals) {
    const rows = Array.isArray(balances?.data) ? balances.data : [];
    const existing = new Set(rows.map(({ tick }) => String(tick)));
    const added = [...totals.keys()].filter((tick) => !existing.has(tick)).map((tick) => ({
        _pending_balance: true,
        amount: '0',
        coin_price: null,
        decimals: 8,
        tick,
    }));
    const data = [...rows, ...added];
    const total = Number(balances?.total) || rows.length;
    return { ...balances, data, total };
}

function basePendingRow(row) {
    return {
        ...row,
        _pending: true,
        action_index: null,
        state: row.state ?? (row.block_index == null ? 'unconfirmed' : 'confirmed_indexing'),
        timestamp: row.block_time ?? row.first_seen,
    };
}

function sumAmounts(legs) {
    const parts = legs.map(({ amount }) => decimalParts(amount));
    const scale = parts.reduce((largest, part) => Math.max(largest, part.scale), 0);
    const digits = parts.reduce((total, part) => total + scaled(part, scale), 0n);
    const negative = digits < 0n;
    const absolute = String(negative ? -digits : digits).padStart(scale + 1, '0');
    const integer = scale === 0 ? absolute : absolute.slice(0, -scale);
    const fraction = scale === 0 ? '' : absolute.slice(-scale).replace(/0+$/, '');
    return `${negative ? '-' : ''}${integer}${fraction ? `.${fraction}` : ''}`;
}

function pendingSendRows(pending, address) {
    return (pending?.data ?? []).filter((row) => {
        const credits = row.pending?.credits ?? [];
        return String(row.action).toUpperCase() === 'SEND'
            && (row.source === address || credits.some((leg) => leg.address === address));
    }).map((row) => {
        const credits = row.pending?.credits ?? [];
        const base = basePendingRow(row);
        const sender = row.source === address;
        const relevant = sender ? credits : credits.filter((leg) => leg.address === address);
        const total = Number(row.recipient_count)
            || Number(row.pending_counts?.credits) || credits.length;
        const totals = row.pending_totals?.credits ?? [];
        const ticks = new Set((totals.length > 0 ? totals : relevant)
            .map(({ tick }) => String(tick)));
        const complete = !sender || relevant.length === total;
        const exactReturnedTotal = complete && relevant.length > 0 && ticks.size === 1
            ? sumAmounts(relevant) : null;
        const direct = relevant.length === 1 ? relevant[0] : null;
        const several = sender && total > 1;
        // A receiver's legs may be cut short; the server's total covers all of them.
        const received = !sender && totals.length === 1 ? totals[0].amount : null;
        return {
            ...base,
            _send_recipient_count: several ? total : null,
            key: `${row.tx_hash}:send`,
            amount: ticks.size > 1 ? null : several
                ? row.recipient_total ?? exactReturnedTotal
                : received ?? direct?.amount ?? exactReturnedTotal,
            destination: several ? null : direct?.address ?? (sender ? null : address),
            tick: ticks.size > 1 ? null : direct?.tick ?? row.recipient_tick ?? relevant[0]?.tick,
        };
    });
}

function pendingLegRows(pending, address, kind) {
    return (pending?.data ?? []).flatMap((row) => {
        const legs = (row.pending?.[kind] ?? []).filter((leg) => leg.address === address);
        const totals = row.pending_totals?.[kind] ?? [];
        const total = totals.length === 1 ? totals[0] : null;
        if (legs.length === 0) return [];
        return [{
            ...basePendingRow(row),
            key: `${row.tx_hash}:${kind}`,
            address,
            amount: total?.amount ?? sumAmounts(legs),
            tick: total?.tick ?? legs[0]?.tick,
        }];
    });
}

export function pendingRowsForTab(pending, address, tab) {
    if (tab === 'history') return (pending?.data ?? []).map((row) => basePendingRow(row));
    if (tab === 'sends') return pendingSendRows(pending, address);
    if (tab === 'debits') return pendingLegRows(pending, address, 'debits');
    if (tab === 'credits') return pendingLegRows(pending, address, 'credits');
    return [];
}
