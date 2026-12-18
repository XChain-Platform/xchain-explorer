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
        amount: '0',
        coin_price: null,
        decimals: 8,
        tick,
    }));
    const data = [...rows, ...added];
    const total = Math.max(Number(balances?.total) || 0, data.length);
    return { ...balances, data, total };
}

export function pendingHistoryRows(pending) {
    return (pending?.data ?? []).map((row) => ({
        ...row,
        _pending: true,
        timestamp: row.block_time,
    }));
}
