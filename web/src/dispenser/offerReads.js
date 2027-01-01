// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { baseOf } from '../api/networks.js';
import {
    COIN_DECIMALS, dispenserRows, fiatPriced, missesSome, paymentAddress, readDecimals, sameAddress, takesPayment,
} from './dispenser.js';
import { ROW_LIMIT } from './useAddressDispensers.js';

// The most letters a token name can have.
export const NAME_LIMIT = 250;
// How many dispensers one page of the list shows.
export const PAGE_ROWS = 12;
// How many full answers a search for a dispenser that sells goes through.
const MOST_PAGES = 10;
// The key of the blockchain's own coin. Every token key starts with another word.
const COIN_KEY = 'coin';

export function tokenKey(tick) {
    return `token ${tick}`;
}

// Names the key of what a dispenser is paid with.
export function currencyKey(row) {
    return row?.get_tick ? tokenKey(row.get_tick) : COIN_KEY;
}

// The server calls the coin itself `coin` and finds a token by its name in any spelling, so a
// token of that very name is asked for in capitals.
function acceptsValue({ token, code }) {
    if (!token) return 'coin';
    return code === 'coin' ? 'COIN' : code;
}

function count(value) {
    const number = Number(value ?? NaN);
    return Number.isSafeInteger(number) && number >= 0 ? number : null;
}

function acceptedCurrency(entry, coin) {
    const token = entry?.tick !== null;
    const dispensers = count(entry?.dispensers);
    if ((token && (typeof entry?.tick !== 'string' || entry.tick === '')) || !dispensers) {
        throw new Error('Unreadable list of what is accepted');
    }
    return {
        key: token ? tokenKey(entry.tick) : COIN_KEY,
        code: token ? entry.tick : baseOf(coin) ?? coin,
        token,
        decimals: token ? readDecimals(entry.decimals) : COIN_DECIMALS,
        count: dispensers,
    };
}

/**
 * Reads what the open dispensers paid at an address take, the blockchain's own coin first.
 *
 * `total` counts every coin and token, also those beyond the longest answer. `dispensers` counts
 * the dispensers of all of them and is null when some are missing. `sells` counts the different
 * tokens for sale, or is null when the server does not say.
 */
export async function readAccepted(client, coin, address, signal) {
    const body = await client.read('dispensersAccepted', { COIN: coin }, { query: { address }, signal });
    const total = count(body?.total);
    if (!Array.isArray(body?.data) || total === null || total < body.data.length
        || (total > 0 && body.data.length === 0)) {
        throw new Error('Unreadable list of what is accepted');
    }
    const currencies = body.data.map((entry) => acceptedCurrency(entry, coin));
    return {
        currencies,
        total,
        dispensers: total === currencies.length
            ? currencies.reduce((sum, { count: some }) => sum + some, 0) : null,
        sells: count(body.sells) || null,
    };
}

// Takes only rows that are paid at this address, so an answer to another question never counts.
function rowsAt(body, coin, address) {
    const total = count(body?.total);
    if (!Array.isArray(body?.data) || total === null || (total > 0 && body.data.length === 0)) {
        throw new Error('Unreadable list of dispensers');
    }
    if (!body.data.every((row) => sameAddress(paymentAddress(row), address))) {
        throw new Error('The list holds dispensers of another address');
    }
    // The coin can be written with or without its network, which is the same coin here.
    return body.data.map((row) => (
        !row.get_tick && row.get_coin === coin ? { ...row, get_coin: baseOf(coin) ?? coin } : row
    ));
}

function oldestFirst(rows) {
    return rows.every((row, index) => index === 0
        || Number(rows[index - 1].action_index) < Number(row.action_index));
}

/** Reads who serves a payment in one coin or token: the oldest dispensers first, as the chain does. */
export async function readServing(client, coin, address, currency, signal) {
    const body = await client.read('dispensers', { COIN: coin }, {
        query: { address, open: 1, accepts: acceptsValue(currency), order: 'oldest', limit: ROW_LIMIT },
        signal,
    });
    const data = rowsAt(body, coin, address);
    if (!data.every((row) => currencyKey(row) === currency.key) || !oldestFirst(data)
        || Number(body.total) < data.length || (missesSome(body) && data.length < ROW_LIMIT)) {
        throw new Error('The list does not answer who serves the payment');
    }
    return { data, total: Number(body.total) };
}

/** Reads one page of the dispensers to look through. `accepts` is a currency, or null for all. */
export async function readListPage(client, coin, address, { accepts, sells, order, page }, signal) {
    const query = { address, open: 1, order, page, limit: PAGE_ROWS };
    if (accepts) query.accepts = acceptsValue(accepts);
    if (sells) query.sells = sells;
    const body = await client.read('dispensers', { COIN: coin }, { query, signal }).catch((error) => {
        // The server refuses words that no token name can begin with.
        if (sells && error?.status === 400) return { data: [], total: 0 };
        throw error;
    });
    // A page past the end of a list that got shorter is empty, and its number of rows still counts.
    const total = count(body?.total);
    if (page > 1 && total !== null && dispenserRows(body).length === 0) return { rows: [], total };
    return { rows: rowsAt(body, coin, address), total };
}

// Goes through the open dispensers of an address until `found` names something in one answer, or
// `last` tells that no later answer can hold more.
async function search(client, coin, address, query, { found, last = () => false }, signal) {
    for (let page = 1; page <= MOST_PAGES; page += 1) {
        const body = await client.read('dispensers', { COIN: coin }, {
            query: { address, open: 1, ...query, page, limit: ROW_LIMIT }, signal,
        });
        const rows = rowsAt(body, coin, address);
        const answer = found(rows.filter((row) => takesPayment(row, coin)));
        if (answer) return answer;
        if (last(rows) || page * ROW_LIMIT >= Number(body.total)) return null;
    }
    return null;
}

/** Finds the lowest fixed price in one coin or token at which a dispenser sells now, or null. */
export function readLowestPrice(client, coin, address, currency, signal) {
    return search(client, coin, address, { accepts: acceptsValue(currency), order: 'price' }, {
        found: (rows) => rows.find((row) => currencyKey(row) === currency.key && !fiatPriced(row))?.get_amount,
        // Prices in a currency come after every fixed one.
        last: (rows) => rows.some(fiatPriced),
    }, signal);
}

/**
 * Finds the coin or token to start with, or null: the first one with a fixed price at which a
 * dispenser sells now, or else the first one that buys anything.
 */
export async function readStart(client, coin, address, currencies, signal) {
    const selling = new Set();
    const among = (keys) => currencies.find(({ key }) => keys.has(key));
    const fixed = await search(client, coin, address, { order: 'oldest' }, {
        found: (rows) => {
            rows.forEach((row) => selling.add(currencyKey(row)));
            return among(new Set(rows.filter((row) => !fiatPriced(row)).map(currencyKey)));
        },
    }, signal);
    return fixed ?? among(selling) ?? null;
}
