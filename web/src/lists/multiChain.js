/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { CHAINS, baseOf } from '../api/networks.js';
import { readChainWindow } from './chainWindow.js';
import { mergeNewestBy } from './multiChainSort.js';
import { cursorKey, moveWindows, pageMove } from './multiChainCursor.js';
import {
    pageFromWindows,
    readMoveWindows,
    wholeListFits,
    wholeListPage,
} from './multiChainMoves.js';
import { getPreference } from '../shell/preferences.js';
import {
    actionWindowPlan,
    advanceActionOffsets,
    blockPagePlan,
    windowPlan,
} from '../pages/home/homePaging.js';

const DEFAULT_ROW_LIMIT = 10;
const MAX_ROW_LIMIT = 100;

export { windowPlan };

export function homeRowLimit(storage) {
    const preferred = Number(getPreference('rows', storage));
    if (!Number.isFinite(preferred)) return DEFAULT_ROW_LIMIT;
    return Math.min(MAX_ROW_LIMIT, Math.max(DEFAULT_ROW_LIMIT, Math.round(preferred / 10) * 10));
}

function actionKey(coin, actionIndex) {
    return `${coin}:${String(actionIndex)}`;
}

export function actionRows(coin, history, actions) {
    const senders = new Map(
        (Array.isArray(actions.data) ? actions.data : [])
            .map((action) => [actionKey(coin, action.action_index), action.source])
    );

    return (Array.isArray(history.data) ? history.data : []).map((row) => {
        const details = row.details && typeof row.details === 'object' ? row.details : {};
        return {
            ...row,
            ...details,
            source: senders.get(actionKey(coin, row.action_index)) ?? details.source,
        };
    });
}

export function compareIndexDescending(left, right, key) {
    try {
        const leftIndex = BigInt(left[key]);
        const rightIndex = BigInt(right[key]);
        if (leftIndex !== rightIndex) return leftIndex > rightIndex ? -1 : 1;
    } catch {
        const difference = Number(right[key]) - Number(left[key]);
        if (Number.isFinite(difference) && difference !== 0) return difference;
    }
    return 0;
}

export function rowKind(chains) {
    const sample = chains.flatMap(({ rows }) => (Array.isArray(rows) ? rows : []))[0];
    if (sample && Object.hasOwn(sample, 'action_index')) return 'action';
    if (sample && Object.hasOwn(sample, 'block_index')) return 'block';
    return 'generic';
}

export function interleaveIndexed(chains, count, key) {
    const queues = chains.map(({ coin, rows }) => ({
        coin,
        rows: (Array.isArray(rows) ? rows : [])
            .map((row, order) => ({ order, row }))
            .sort((left, right) => (
                compareIndexDescending(left.row, right.row, key)
                || left.order - right.order
            )),
    }));
    const merged = [];

    for (let offset = 0; merged.length < count; offset += 1) {
        let found = false;
        for (const { coin, rows } of queues) {
            if (rows[offset] === undefined) continue;
            merged.push({ ...rows[offset].row, coin });
            found = true;
            if (merged.length === count) break;
        }
        if (!found) break;
    }
    return merged;
}

export function mergeActions(chains, count) {
    let order = 0;
    const rows = chains.flatMap(({ coin, rows: chainRows }) => {
        if (!Array.isArray(chainRows)) return [];

        const chainOrder = CHAINS.indexOf(baseOf(coin));
        return chainRows.map((row) => ({
            chainOrder,
            order: order++,
            row: { ...row, coin },
        }));
    });

    if (rows.every(({ row }) => !Number.isFinite(Number(row.timestamp)))) {
        return interleaveIndexed(chains, count, 'action_index');
    }

    return rows
        .sort((left, right) => {
            const leftTimestamp = Number(left.row.timestamp);
            const rightTimestamp = Number(right.row.timestamp);
            const timestampOrder = (
                (Number.isFinite(rightTimestamp) ? rightTimestamp : -Infinity)
                - (Number.isFinite(leftTimestamp) ? leftTimestamp : -Infinity)
            );
            return timestampOrder
                || left.chainOrder - right.chainOrder
                || (left.row.coin === right.row.coin
                    ? compareIndexDescending(left.row, right.row, 'action_index')
                    : 0)
                || left.order - right.order;
        })
        .slice(0, count)
        .map(({ row }) => row);
}

export function newestAcross(chains, count) {
    const kind = rowKind(chains);
    const limit = count ?? (kind === 'generic' ? 8 : homeRowLimit());
    if (kind === 'block') return interleaveIndexed(chains, limit, 'block_index');
    if (kind === 'action') return mergeActions(chains, limit);

    let order = 0;
    const rows = chains.flatMap(({ coin, rows: chainRows }) => {
        if (!Array.isArray(chainRows)) return [];

        return chainRows.map((row) => ({
            order: order++,
            row: { ...row, coin },
        }));
    });

    return rows
        .sort((left, right) => (
            Number(right.row.timestamp) - Number(left.row.timestamp) || left.order - right.order
        ))
        .slice(0, limit)
        .map(({ row }) => row);
}

export function pageQuery(page, size) {
    return page === 1 ? { limit: size } : { limit: size, page };
}

export async function readWindow(client, resource, coin, offset, size, total, keyAt) {
    const window = await readChainWindow({
        read: client.read,
        endpoint: resource,
        coin,
        start: offset,
        count: size,
        total,
        keyAt,
    });
    if (window.unreachable) {
        const error = new Error('This page sits deeper than the API serves from either end');
        error.code = 'PAGE_TOO_DEEP';
        throw error;
    }
    return window;
}

function positionKeys(rows, start, field) {
    return Object.fromEntries(rows.map((row, index) => [start + index, row[field]]));
}

function knownKey(keys) {
    return (position) => keys?.[position];
}

export async function loadHomeBlocksPage(
    client,
    chains,
    page,
    size = homeRowLimit(),
    cursor = null,
) {
    const totals = chains.map(({ blocksTotal, blocks }) => (
        Number.isFinite(Number(blocksTotal)) ? blocksTotal : blocks.length
    ));
    const plan = blockPagePlan(totals, page, size);
    const windows = await Promise.all(chains.map(async ({ coin }, index) => {
        const window = await readWindow(
            client,
            'blocks',
            coin,
            plan.offsets[index],
            size,
            totals[index],
            knownKey(cursor?.keys?.[index]),
        );
        return {
            keys: positionKeys(window.rows, plan.offsets[index], 'block_index'),
            rows: window.rows
                .map((row, order) => ({ order, row }))
                .sort((left, right) => (
                    compareIndexDescending(left.row, right.row, 'block_index')
                    || left.order - right.order
                ))
                .map(({ row }) => row),
        };
    }));
    const used = chains.map(() => 0);
    const rows = plan.sequence.flatMap((chainIndex) => {
        const row = windows[chainIndex].rows[used[chainIndex]];
        used[chainIndex] += 1;
        return row === undefined ? [] : [{ ...row, coin: chains[chainIndex].coin }];
    });
    return { ...plan, keys: windows.map(({ keys }) => keys), rows };
}

export async function readActionWindow(client, coin, start, end, total, keyAt) {
    const count = Math.max(0, end - start);
    const [history, actions] = await Promise.all([
        readWindow(client, 'history', coin, start, count, total, keyAt),
        readWindow(client, 'actions', coin, start, count, total, keyAt),
    ]);
    return {
        keys: positionKeys(history.rows, start, 'action_index'),
        rows: actionRows(coin, { data: history.rows }, { data: actions.rows }),
    };
}

export async function loadHomeActionsPage(
    client,
    chains,
    direction,
    offsets,
    currentRows,
    size = homeRowLimit(),
    cursor = null,
) {
    const totals = chains.map(({ actionsTotal, latest }) => (
        Number.isFinite(Number(actionsTotal)) ? actionsTotal : latest.length
    ));
    const pageOffsets = direction === 'next'
        ? advanceActionOffsets(chains.map(({ coin }) => coin), offsets, currentRows)
        : offsets;
    const plan = actionWindowPlan(totals, size, direction, pageOffsets);
    const shownKeys = chains.map(({ coin }, index) => ({
        ...cursor?.keys?.[index],
        ...positionKeys(
            currentRows.filter((row) => row.coin === coin),
            offsets[index],
            'action_index',
        ),
    }));
    const windows = await Promise.all(chains.map(({ coin }, index) => (
        readActionWindow(
            client,
            coin,
            plan.starts[index],
            plan.ends[index],
            totals[index],
            knownKey(shownKeys[index]),
        )
    )));
    const candidates = newestAcross(chains.map(({ coin }, index) => ({
        coin,
        rows: windows[index].rows,
    })), windows.reduce((sum, window) => sum + window.rows.length, 0));
    const rows = plan.keep === 'oldest'
        ? candidates.slice(-plan.count)
        : candidates.slice(0, plan.count);
    const selectedCounts = new Map(chains.map(({ coin }) => [coin, 0]));
    rows.forEach(({ coin }) => selectedCounts.set(coin, selectedCounts.get(coin) + 1));
    const nextOffsets = plan.keep === 'oldest'
        ? plan.ends.map((end, index) => end - selectedCounts.get(chains[index].coin))
        : plan.starts;
    return { keys: windows.map(({ keys }) => keys), offsets: nextOffsets, rows };
}

function normalizedWhole(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(1, Math.trunc(number)) : fallback;
}

function multiChainRows(reads) {
    let order = 0;
    return reads
        .flatMap(({ coin, rows }, chainOrder) => (
            (Array.isArray(rows) ? rows : []).map((row) => ({
                chainOrder,
                order: order++,
                row: { ...row, coin },
            }))
        ))
        .sort((left, right) => {
            const leftTimestamp = Number(left.row.timestamp);
            const rightTimestamp = Number(right.row.timestamp);
            const timestampOrder = (
                (Number.isFinite(rightTimestamp) ? rightTimestamp : -Infinity)
                - (Number.isFinite(leftTimestamp) ? leftTimestamp : -Infinity)
            );
            return timestampOrder
                || compareIndexDescending(left.row, right.row, 'block_index')
                || left.chainOrder - right.chainOrder
                || left.order - right.order;
        })
        .map(({ row }) => row);
}

// Read one page of an all-chains list. `cursor` is the previous result's cursor;
// a First, Previous, Next or Last move reads one window per chain beside that
// page (at most two reads each), so page 2 and page 5,000 cost the same.
export async function loadMultiChainPage(
    client,
    chains,
    resource,
    page,
    size,
    sortField,
    mapRows,
    read = client.read,
    cursor = null,
) {
    const normalizedSize = normalizedWhole(size, homeRowLimit());
    const coins = chains.map((chain) => (typeof chain === 'string' ? chain : chain.coin));
    const key = cursorKey(resource, coins, sortField);
    const move = pageMove(normalizedWhole(page, 1), cursor, key, normalizedSize);
    const sorted = typeof sortField === 'string' && sortField.length > 0;
    const merge = sorted ? (reads) => mergeNewestBy(reads, sortField) : multiChainRows;
    const shared = { move, cursor, key, coins, merge, size: normalizedSize, read, resource, mapRows };
    if (sorted && move !== 'first' && wholeListFits(cursor)) return wholeListPage(shared);

    const plan = moveWindows(move, cursor, normalizedSize, coins.length);
    const known = move === 'first' ? null : cursor.totals;
    const windows = await readMoveWindows({ read, resource, coins, plan, known, mapRows, cursor });
    return pageFromWindows({ ...shared, plan, windows, exact: !sorted });
}
