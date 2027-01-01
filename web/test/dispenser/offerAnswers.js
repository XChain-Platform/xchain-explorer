// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { paymentAddress, purchasesLeft, sameAddress } from '../../src/dispenser/dispenser.js';

const statusOf = (row) => String(row.state?.status ?? row.current_status ?? '').toLowerCase();
const plain = (value) => String(value ?? '').toLowerCase();

function ordered(rows, order) {
    const byAge = (left, right) => Number(left.action_index) - Number(right.action_index);
    const by = {
        oldest: byAge,
        newest: (left, right) => byAge(right, left),
        price: (left, right) => Number(Boolean(left.fiat_code)) - Number(Boolean(right.fiat_code))
            || Number(left.get_amount) - Number(right.get_amount) || byAge(left, right),
        left: (left, right) => Number(purchasesLeft(right)) - Number(purchasesLeft(left)) || byAge(left, right),
    }[order];
    if (!by) throw new Error(`Unknown order ${order}`);
    return [...rows].sort(by);
}

function accepted(rows, unread) {
    const counts = new Map();
    for (const row of rows) {
        const tick = row.get_tick ?? null;
        const entry = counts.get(tick) ?? { tick, decimals: row.get_decimals ?? null, dispensers: 0 };
        entry.dispensers += 1;
        counts.set(tick, entry);
    }
    const data = [...counts.values()].sort((left, right) => (
        Number(left.tick !== null) - Number(right.tick !== null)
        || right.dispensers - left.dispensers || (left.tick < right.tick ? -1 : 1)
    ));
    if (data.length > 0) data[0].dispensers += unread;
    return { data: data.slice(0, 1000), total: data.length, sells: new Set(rows.map((row) => row.give_tick)).size };
}

/** Answers the reads of an address the way the server does, out of all rows `body` holds. */
export function offerAnswer(endpoint, query, body) {
    if (!Array.isArray(body?.data) || body.total === undefined) return body;
    const unread = Number(body.total) - body.data.length;
    const open = body.data.filter((row) => (
        ['open', 'cancelling'].includes(statusOf(row)) && sameAddress(paymentAddress(row), query.address)
    ));
    if (endpoint === 'dispensersAccepted') return accepted(open, unread);
    const { accepts, sells = '', order, page = 1, limit } = query;
    if (order === 'price' && !accepts) throw new Error('A price needs what it is paid in');
    const found = open.filter((row) => (
        (!accepts || (accepts === 'coin' ? !row.get_tick : plain(row.get_tick) === plain(accepts)))
        && plain(row.give_tick).startsWith(plain(sells))
    ));
    return {
        data: ordered(found, order).slice((page - 1) * limit, page * limit),
        total: found.length + unread,
    };
}

/**
 * Lets a `read` that only knows `addressDispensers` answer the two newer reads from the same rows.
 * What fails or hangs for the one does so for the others.
 */
export function withOffers(read) {
    return (endpoint, params, options = {}) => {
        if (endpoint !== 'dispensersAccepted' && endpoint !== 'dispensers') return read(endpoint, params, options);
        const { query } = options;
        return Promise.resolve(read('addressDispensers', { COIN: params.COIN, QUERY: query.address }, options))
            .then((body) => offerAnswer(endpoint, query, body));
    };
}

/** Answers a list as full as one read can be, with the given rows as its oldest. */
export function hundred(rows, filler) {
    return [...rows, ...Array.from({ length: 100 - rows.length }, (_, index) => filler(index))];
}
