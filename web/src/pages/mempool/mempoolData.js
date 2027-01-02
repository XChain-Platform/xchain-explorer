// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { apiClient, createClient } from '../../api/client.js';
import endpoints from '../../api/endpoints.json';
import { isCoin } from '../../api/networks.js';
import { countFromResponse, rowsFromResponse } from '../../lists/useTabCounts.js';
import { loadPending, WINDOW_ROWS } from './loadPending.js';

const CHAIN_TIMEOUT_MS = 10000;

const mempoolClient = createClient({
    templates: { mempool: endpoints.mempool },
    isCoin,
    fetch: (...args) => globalThis.fetch(...args),
    sleep: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
    now: () => Date.now(),
    timeoutMs: CHAIN_TIMEOUT_MS,
});

export const defaultMempoolClient = Object.freeze({
    read(endpoint, params, options) {
        return (endpoint === 'mempool' ? mempoolClient : apiClient).read(endpoint, params, options);
    },
});

function mergeMempoolResponses(mempool, pending) {
    const confirmed = rowsFromResponse(pending).map((row) => ({
        ...row,
        state: 'confirmed_indexing',
        first_seen: row.block_time,
    }));
    const unconfirmed = rowsFromResponse(mempool).map((row) => ({
        ...row,
        state: 'unconfirmed',
    }));
    return {
        data: [...confirmed, ...unconfirmed],
        total: countFromResponse(pending) + countFromResponse(mempool),
    };
}

function readMempool(client, coin, page, size) {
    const query = page > 1 ? { limit: size, page } : { limit: size };
    return client.read('mempool', { COIN: coin }, { query: { ...query, view: 'summary' } })
        .catch((error) => {
            if (error?.status !== 400 && error?.status !== 404) throw error;
            return client.read('mempool', { COIN: coin }, { query });
        });
}

async function mempoolWindow(client, coin, size, offset, count, page, first) {
    if (count <= 0) return [];
    const from = Math.floor(offset / size) + 1;
    const skip = offset % size;
    const numbers = skip + count > size ? [from, from + 1] : [from];
    const bodies = await Promise.all(numbers.map((number) => (
        number === page ? first : readMempool(client, coin, number, size)
    )));
    return bodies.flatMap(rowsFromResponse).slice(skip, skip + count);
}

export async function mempoolPage(client, coin, page, size) {
    const results = await Promise.allSettled([
        readMempool(client, coin, page, size),
        loadPending(client, coin),
    ]);
    if (results.every(({ status }) => status === 'rejected')) throw results[0].reason;
    const [mempool, pending] = results.map((result) => (
        result.status === 'fulfilled' ? result.value : { data: [], total: 0 }
    ));
    const blockRows = rowsFromResponse(pending);
    const start = (page - 1) * size;
    const shown = blockRows.slice(start, start + size);
    const rows = results[0].status === 'fulfilled' ? await mempoolWindow(client, coin, size,
        Math.max(0, start - blockRows.length), size - shown.length, page, mempool) : [];
    return mergeMempoolResponses(
        { data: rows, total: countFromResponse(mempool) },
        { data: shown, total: countFromResponse(pending) },
    );
}

// The data service orders its waiting window by hash, so newest first needs the
// whole window (it serves at most 500 rows a chain, 100 a request).
const WINDOW_PAGE = 100;
const WINDOW_PAGES = WINDOW_ROWS / WINDOW_PAGE;
export { WINDOW_ROWS };

async function mempoolRows(client, coin) {
    const first = await readMempool(client, coin, 1, WINDOW_PAGE);
    const pages = Math.min(WINDOW_PAGES, Math.ceil(countFromResponse(first) / WINDOW_PAGE));
    const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, index) => (
        readMempool(client, coin, index + 2, WINDOW_PAGE)
    )));
    return {
        capped: countFromResponse(first) >= WINDOW_ROWS,
        data: [first, ...rest].flatMap(rowsFromResponse),
    };
}

function withTimeout(request, timeoutMs, coin) {
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${coin} mempool timed out`)), timeoutMs);
    });
    return Promise.race([request, timeout]).finally(() => clearTimeout(timer));
}

// One chain's rows; a chain whose mempool read fails is named as missing.
async function chainWindow(client, coin, timeoutMs) {
    const [mempool, pending] = await Promise.allSettled([
        withTimeout(mempoolRows(client, coin), timeoutMs, coin),
        withTimeout(loadPending(client, coin), timeoutMs, coin),
    ]);
    const { data } = mergeMempoolResponses(
        { data: mempool.value?.data ?? [] },
        pending.status === 'fulfilled' ? pending.value : { data: [] },
    );
    return {
        capped: mempool.value?.capped === true,
        missing: mempool.status === 'rejected',
        rows: data.map((row) => ({ ...row, coin })),
    };
}

const seen = (row) => Number(row.first_seen) || 0;

export async function loadAllMempool(client, coins, timeoutMs = CHAIN_TIMEOUT_MS) {
    const chains = await Promise.all(coins.map((coin) => chainWindow(client, coin, timeoutMs)));
    return {
        rows: chains.flatMap(({ rows }) => rows).sort((left, right) => seen(right) - seen(left)),
        missing: coins.filter((_, index) => chains[index].missing),
        capped: coins.filter((_, index) => chains[index].capped),
    };
}
