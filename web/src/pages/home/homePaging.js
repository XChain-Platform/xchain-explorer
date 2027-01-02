/*********************************************************************
 *
 * Copyright (c) 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *********************************************************************/

import { onChain } from '../../lists/onChain.js';

function whole(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, Math.trunc(number)) : 0;
}

export function homeTotal(totals) {
    return totals.reduce((sum, total) => sum + whole(total), 0);
}

export function homePageCount(totals, size) {
    const count = homeTotal(totals);
    return count === 0 ? 1 : Math.ceil(count / Math.max(1, whole(size)));
}

export function windowPlan(offset, size, total) {
    const normalizedSize = Math.max(1, whole(size));
    const normalizedOffset = whole(offset);
    const normalizedTotal = whole(total);
    const count = Math.min(normalizedSize, Math.max(0, normalizedTotal - normalizedOffset));
    if (count === 0) {
        return { count, pages: [], sliceStart: 0 };
    }

    const firstPage = Math.floor(normalizedOffset / normalizedSize) + 1;
    const lastPage = Math.floor((normalizedOffset + count - 1) / normalizedSize) + 1;
    const pages = firstPage === lastPage ? [firstPage] : [firstPage, lastPage];
    return {
        count,
        pages,
        sliceStart: normalizedOffset - (firstPage - 1) * normalizedSize,
    };
}

function compareHeightDescending(left, right) {
    try {
        const leftHeight = BigInt(left.block_index);
        const rightHeight = BigInt(right.block_index);
        if (leftHeight !== rightHeight) return leftHeight > rightHeight ? -1 : 1;
    } catch {
        const difference = Number(right.block_index) - Number(left.block_index);
        if (Number.isFinite(difference) && difference !== 0) return difference;
    }
    return 0;
}

function timestamp(row) {
    const value = Number(row.timestamp);
    return Number.isFinite(value) ? value : -Infinity;
}

export function newestBlocksAcross(chains, count = homeTotal(
    chains.map(({ rows }) => (Array.isArray(rows) ? rows.length : 0)),
)) {
    return chains.flatMap(({ coin, rows }) => (
        (Array.isArray(rows) ? rows : []).map((row, order) => ({ coin, order, row }))
    )).sort((left, right) => (
        timestamp(right.row) - timestamp(left.row)
        || left.coin.localeCompare(right.coin)
        || compareHeightDescending(left.row, right.row)
        || left.order - right.order
    )).slice(0, whole(count)).map(({ coin, row }) => onChain(row, coin));
}

export function advanceActionOffsets(coins, offsets, rows) {
    const positions = new Map(coins.map((coin, index) => [coin, index]));
    const next = offsets.map(whole);
    rows.forEach(({ coin }) => {
        const index = positions.get(coin);
        if (index !== undefined) next[index] += 1;
    });
    return next;
}

export function actionWindowPlan(totals, size, direction, offsets = []) {
    const normalized = totals.map(whole);
    const normalizedSize = Math.max(1, whole(size));
    const current = normalized.map((total, index) => Math.min(total, whole(offsets[index])));
    const total = homeTotal(normalized);
    const pages = homePageCount(normalized, normalizedSize);
    const lastCount = total - (pages - 1) * normalizedSize || normalizedSize;

    if (direction === 'first') {
        return {
            count: Math.min(normalizedSize, total),
            ends: normalized.map((value) => Math.min(value, normalizedSize)),
            keep: 'newest',
            starts: normalized.map(() => 0),
        };
    }
    if (direction === 'last') {
        return {
            count: Math.min(lastCount, total),
            ends: [...normalized],
            keep: 'oldest',
            starts: normalized.map((value) => Math.max(0, value - lastCount)),
        };
    }
    if (direction === 'previous') {
        return {
            count: Math.min(normalizedSize, homeTotal(current)),
            ends: current,
            keep: 'oldest',
            starts: current.map((value) => Math.max(0, value - normalizedSize)),
        };
    }

    const starts = current;
    return {
        count: Math.min(normalizedSize, Math.max(0, total - homeTotal(starts))),
        ends: starts.map((value, index) => Math.min(normalized[index], value + normalizedSize)),
        keep: 'newest',
        starts,
    };
}
