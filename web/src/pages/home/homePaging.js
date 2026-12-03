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

export function interleaveOffsets(totals, position) {
    const normalized = totals.map(whole);
    const target = Math.min(whole(position), homeTotal(normalized));
    let low = 0;
    let high = normalized.reduce((maximum, total) => Math.max(maximum, total), 0);

    while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        const before = normalized.reduce((sum, total) => sum + Math.min(total, middle), 0);
        if (before <= target) low = middle;
        else high = middle - 1;
    }

    const offsets = normalized.map((total) => Math.min(total, low));
    let remaining = target - homeTotal(offsets);
    for (let index = 0; index < normalized.length && remaining > 0; index += 1) {
        if (normalized[index] <= low) continue;
        offsets[index] += 1;
        remaining -= 1;
    }
    return offsets;
}

export function blockPagePlan(totals, page, size) {
    const normalized = totals.map(whole);
    const normalizedSize = Math.max(1, whole(size));
    const pages = homePageCount(normalized, normalizedSize);
    const normalizedPage = Math.min(Math.max(1, whole(page)), pages);
    const total = homeTotal(normalized);
    const position = Math.min((normalizedPage - 1) * normalizedSize, total);
    const count = Math.min(normalizedSize, total - position);
    const offsets = interleaveOffsets(normalized, position);
    const cursors = [...offsets];
    const sequence = [];

    while (sequence.length < count) {
        let selected = -1;
        for (let index = 0; index < normalized.length; index += 1) {
            if (cursors[index] >= normalized[index]) continue;
            if (selected === -1
                || cursors[index] < cursors[selected]
                || (cursors[index] === cursors[selected] && index < selected)) {
                selected = index;
            }
        }
        if (selected === -1) break;
        sequence.push(selected);
        cursors[selected] += 1;
    }

    return { count, offsets, page: normalizedPage, pages, sequence, total };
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
