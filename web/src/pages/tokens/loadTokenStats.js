// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { fanout } from '../../api/fanout.js';
import { NETWORK_COINS } from '../../api/networks.js';

const BOARD_SOURCES = Object.freeze({
    held: Object.freeze({ list: 'top_by_holders', metric: 'holders' }),
    new: Object.freeze({ list: 'newest', metric: 'block_time', secondary: 'block_index' }),
    trending: Object.freeze({ list: 'top_by_activity', metric: 'actions' }),
    dispensed: Object.freeze({ list: 'top_by_dispenses', metric: 'dispenses' }),
    supply: Object.freeze({ list: 'top_by_supply', metric: 'supply', decimal: true }),
});

function decimalParts(value) {
    const text = String(value ?? '0');
    if (!/^\d+(?:\.\d*)?$/.test(text)) return ['0', ''];
    const [rawInteger, fraction = ''] = text.split('.');
    return [rawInteger.replace(/^0+(?=\d)/, ''), fraction];
}

function compareDecimal(left, right) {
    const [leftInteger, leftFraction] = decimalParts(left);
    const [rightInteger, rightFraction] = decimalParts(right);

    if (leftInteger.length !== rightInteger.length) {
        return leftInteger.length < rightInteger.length ? -1 : 1;
    }
    if (leftInteger !== rightInteger) return leftInteger < rightInteger ? -1 : 1;

    const fractionLength = Math.max(leftFraction.length, rightFraction.length);
    const normalizedLeft = leftFraction.padEnd(fractionLength, '0');
    const normalizedRight = rightFraction.padEnd(fractionLength, '0');
    if (normalizedLeft === normalizedRight) return 0;
    return normalizedLeft < normalizedRight ? -1 : 1;
}

function numericValue(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
}

function compareRows(left, right, board) {
    const metricOrder = board.decimal
        ? compareDecimal(right.row[board.metric], left.row[board.metric])
        : numericValue(right.row[board.metric]) - numericValue(left.row[board.metric]);
    if (metricOrder !== 0) return metricOrder;

    if (board.secondary) {
        const secondaryOrder = numericValue(right.row[board.secondary])
            - numericValue(left.row[board.secondary]);
        if (secondaryOrder !== 0) return secondaryOrder;
    }

    if (left.coinOrder !== right.coinOrder) return left.coinOrder - right.coinOrder;
    const rankOrder = numericValue(left.row.rank) - numericValue(right.row.rank);
    return rankOrder || left.rowOrder - right.rowOrder;
}

function mergeBoard(board, selectedCoins, readsByCoin) {
    const selectedReads = selectedCoins.map((coin) => readsByCoin.get(coin));
    const isCounting = selectedReads.some((read) => (
        read?.ok
        && (read.data?.[board.list] === null
            || read.data?.counting?.includes(board.list))
    ));
    if (isCounting) return null;

    const rows = selectedCoins.flatMap((coin, coinOrder) => {
        const read = readsByCoin.get(coin);
        const source = read?.ok && Array.isArray(read.data?.[board.list])
            ? read.data[board.list]
            : [];
        return source.map((row, rowOrder) => ({ coin, coinOrder, row, rowOrder }));
    });

    return rows
        .sort((left, right) => compareRows(left, right, board))
        .slice(0, 10)
        .map(({ coin, row }, index) => ({ ...row, coin, rank: index + 1 }));
}

// Lists the selected chains by token count; a chain without a count follows in network order.
function chainRows(selectedCoins, readsByCoin) {
    return selectedCoins
        .map((coin) => {
            const read = readsByCoin.get(coin);
            const data = read?.ok ? read.data : null;
            return {
                coin,
                failed: !read?.ok,
                tokens: data?.tokens_total ?? null,
                held: data?.top_by_holders?.[0] ?? null,
                heldCounting: Boolean(read?.ok) && !Array.isArray(data?.top_by_holders),
                newest: data?.newest?.[0] ?? null,
                newestCounting: Boolean(read?.ok) && !Array.isArray(data?.newest),
            };
        })
        .sort((left, right) => (
            Number(left.tokens === null) - Number(right.tokens === null)
            || numericValue(right.tokens) - numericValue(left.tokens)
        ));
}

export async function loadTokenStats({ network, coins, readOne } = {}) {
    const networkCoins = NETWORK_COINS[network] || [];
    const requestedCoins = Array.isArray(coins) ? coins : networkCoins;
    const selectedCoins = requestedCoins.filter((coin, index) => (
        networkCoins.includes(coin) && requestedCoins.indexOf(coin) === index
    ));
    const reads = await fanout(networkCoins, readOne);
    const readsByCoin = new Map(reads.map((read) => [read.coin, read]));
    const counts = Object.fromEntries(networkCoins.map((coin) => {
        const read = readsByCoin.get(coin);
        return [coin, read?.ok ? read.data?.tokens_total ?? null : null];
    }));
    const failed = reads.filter(({ ok }) => !ok).map(({ coin }) => coin);
    const boards = Object.fromEntries(Object.entries(BOARD_SOURCES).map(([name, board]) => (
        [name, mergeBoard(board, selectedCoins, readsByCoin)]
    )));
    const counting = [...new Set(selectedCoins.flatMap((coin) => {
        const read = readsByCoin.get(coin);
        if (!read?.ok || !Array.isArray(read.data?.counting)) return [];
        return read.data.counting;
    }))];

    return {
        coins: selectedCoins,
        counts,
        failed,
        boards,
        chains: chainRows(selectedCoins, readsByCoin),
        ...(counting.length > 0 ? { counting } : {}),
    };
}
