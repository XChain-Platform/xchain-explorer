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

import { fanout } from '../../api/fanout.js';
import { NETWORK_COINS, btcCoin } from '../../api/networks.js';
import {
    actionRows,
    compareIndexDescending,
    homeRowLimit,
    loadHomeActionsPage,
    newestAcross,
    readWindow,
} from '../../lists/multiChain.js';
import {
    actionWindowPlan,
    advanceActionOffsets,
    homePageCount,
    newestBlocksAcross,
} from './homePaging.js';
import { loadPending } from '../mempool/loadPending.js';
import { arrivedRound, readPriceRound } from '../prices/priceRound.js';

export {
    homeRowLimit,
    loadHomeActionsPage,
    newestAcross,
};

function positionKeys(rows, start) {
    return Object.fromEntries(rows.map((row, index) => [start + index, row.block_index]));
}

function knownKey(keys) {
    return (position) => keys?.[position];
}

async function readBlockWindow(client, coin, start, end, total, keys, direction) {
    const count = Math.max(0, end - start);
    if (count === 0) return { rows: [] };
    const nextBound = direction === 'next' && start > 0 ? keys[start - 1] : undefined;
    const previousBound = direction === 'previous' ? keys[end] : undefined;
    if (nextBound !== undefined || previousBound !== undefined) {
        const bound = nextBound !== undefined ? { before: nextBound } : { after: previousBound };
        const body = await client.read('blocks', { COIN: coin }, { query: { limit: count, ...bound } });
        return { rows: Array.isArray(body?.data) ? body.data : [] };
    }
    return readWindow(client, 'blocks', coin, start, count, total, knownKey(keys));
}

export async function loadHomeBlocksPage(
    client,
    chains,
    direction,
    offsets,
    currentRows,
    size = homeRowLimit(),
    cursor = null,
) {
    const totals = chains.map(({ blocksTotal, blocks }) => (
        Number.isFinite(Number(blocksTotal)) ? Number(blocksTotal) : blocks.length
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
        ),
    }));
    const windows = await Promise.all(chains.map(async ({ coin }, index) => {
        const start = plan.starts[index];
        const window = await readBlockWindow(
            client,
            coin,
            start,
            plan.ends[index],
            totals[index],
            shownKeys[index],
            direction,
        );
        const rows = window.rows
            .map((row, order) => ({ order, row }))
            .sort((left, right) => (
                compareIndexDescending(left.row, right.row, 'block_index')
                || left.order - right.order
            ))
            .map(({ row }) => row);
        return {
            keys: { ...shownKeys[index], ...positionKeys(rows, start) },
            rows,
        };
    }));
    const candidates = newestBlocksAcross(chains.map(({ coin }, index) => ({
        coin,
        rows: windows[index].rows,
    })));
    const rows = plan.keep === 'oldest'
        ? candidates.slice(-plan.count)
        : candidates.slice(0, plan.count);
    const selectedCounts = new Map(chains.map(({ coin }) => [coin, 0]));
    rows.forEach(({ coin }) => selectedCounts.set(coin, selectedCounts.get(coin) + 1));
    const nextOffsets = plan.keep === 'oldest'
        ? plan.ends.map((end, index) => end - selectedCounts.get(chains[index].coin))
        : plan.starts;
    return {
        keys: windows.map(({ keys }) => keys),
        offsets: nextOffsets,
        pages: homePageCount(totals, size),
        rows,
    };
}

async function readLegacyHome(coin, limit, read, readNetwork) {
    const params = { COIN: coin };
    const [network, blocks, history, actions] = await Promise.all([
        readNetwork(coin),
        read('blocks', params, { query: { limit } }),
        read('history', params, { query: { limit } }),
        read('actions', params, { query: { limit } }),
    ]);
    return { network, blocks, history, actionsTotal: actions.total, actions };
}

async function readHomeChain(coin, limit, read, readNetwork) {
    try {
        const body = await read('home', { COIN: coin }, { query: { limit, view: 'summary' } });
        return body;
    } catch (error) {
        // Fall back only when an older server has no aggregate route. Other
        // failures retain their status and isolate this chain through fanout.
        const unsupportedClient = error?.message === 'Unexpected resource: home';
        if (error?.status !== 400 && error?.status !== 404 && !unsupportedClient) throw error;
        if (!unsupportedClient) {
            try {
                return await read('home', { COIN: coin }, { query: { limit } });
            } catch (fallbackError) {
                if (fallbackError?.status !== 404) throw fallbackError;
            }
        }
        return readLegacyHome(coin, limit, read, readNetwork);
    }
}

export async function loadHome(client, network, coins, read = client.read, storage) {
    if (!Object.hasOwn(NETWORK_COINS, network)) {
        throw new RangeError(`Invalid network: ${network}`);
    }

    const networkCoins = NETWORK_COINS[network];
    let selectedCoins = networkCoins;
    if (coins !== undefined) {
        if (!Array.isArray(coins) || coins.length === 0) {
            throw new RangeError(`Invalid coins for network: ${network}`);
        }
        if (coins.some((coin) => !networkCoins.includes(coin))) {
            throw new RangeError(`Invalid coins for network: ${network}`);
        }
        selectedCoins = networkCoins.filter((coin) => coins.includes(coin));
    }

    const limit = homeRowLimit(storage);
    const readNetwork = read === client.read && typeof client.readNetwork === 'function'
        ? client.readNetwork
        : (coin) => read('network', { COIN: coin });
    const chainsRead = fanout(selectedCoins, async (coin) => {
        const { network: networkBody, blocks, history, actionsTotal, actions } =
            await readHomeChain(coin, limit, read, readNetwork);

        return {
            network: networkBody,
            actionsTotal,
            blocksTotal: blocks.total,
            blocks: Array.isArray(blocks.data) ? blocks.data : [],
            latest: actionRows(coin, history, actions ?? { data: [] }),
        };
    });
    const bitcoinCoin = btcCoin(network);
    const xchainRead = selectedCoins.includes(bitcoinCoin)
        ? read('token', {
            COIN: bitcoinCoin,
            QUERY: 'XCHAIN',
        }).then(
            (body) => ({ ok: true, body }),
            (error) => ({ ok: false, error })
        )
        : Promise.resolve({ ok: false, skipped: true });

    const priceCoin = selectedCoins.includes(bitcoinCoin) ? bitcoinCoin : selectedCoins[0];
    const priceRead = readPriceRound(
        read('priceSnapshots', { COIN: priceCoin }, { query: { limit: 100 } }),
    );
    // Started last and never awaited, so the count cannot hold the page back.
    const pendingRead = fanout(selectedCoins, (coin) => loadPending(client, coin, read));
    const [chainReads, xchain] = await Promise.all([chainsRead, xchainRead]);
    const chains = chainReads.map(({ coin, ok, data, error }) => (
        ok ? { coin, ok, ...data } : { coin, ok, error }
    ));

    return { chains, xchain, pendingRead, ...await arrivedRound(priceRead) };
}

export const FEE_UNITS = Object.freeze({
    BTC: 'sats/vB',
    DOGE: 'koinu/byte',
    LTC: 'lits/byte',
});

export function sumTotals(values) {
    return values.reduce((sum, value) => {
        const number = Number(value);
        return Number.isFinite(number) ? sum + number : sum;
    }, 0);
}

export function feeUnit(base) {
    return Object.hasOwn(FEE_UNITS, base) ? FEE_UNITS[base] : 'base units';
}
