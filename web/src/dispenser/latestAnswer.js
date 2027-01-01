// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    beingCancelled, buyerLists, dispenserRows, missesSome, paymentAddress, purchasesLeft, sameAddress, standing,
} from './dispenser.js';

const PRICE = Object.freeze(['get_amount', 'get_tick', 'fiat_amount', 'fiat_code', 'oracle_address']);
const STRICTNESS = Object.freeze(['no', 'unsure', 'yes']);

// Writes a value the same way with or without zeros at its end.
function plain(value) {
    return String(value ?? '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

// Finds the dispenser in a list of its address, unless the row names another address or price.
function listedRow(data, body) {
    const row = dispenserRows(body).find(({ action_index: index }) => String(index) === String(data.action_index));
    return row && sameAddress(paymentAddress(row), data.get_address)
        && PRICE.every((key) => plain(row[key]) === plain(data[key])) ? row : null;
}

// Takes the newer limits and keeps every list that one of the two answers names.
function strictLimits(older, newer) {
    const buyers = [...new Set([...buyerLists(newer), ...buyerLists(older)])];
    return buyers.length > 0 ? { ...newer, buyers } : newer;
}

// Keeps what the page read and takes what can change from the newer row. What speaks against a
// payment stays from either: the lower stock, the earlier end, a cancellation and the lists.
function joined(data, row) {
    const older = purchasesLeft(data);
    const newer = purchasesLeft(row);
    const fewerBefore = older !== null && (newer === null || older < newer);
    return {
        ...data,
        price_stale: row.price_stale,
        state: {
            ...data.state,
            status: beingCancelled(data) && row.current_status === 'open' ? data.state.status : row.current_status,
            give_remaining: fewerBefore ? data.state?.give_remaining : row.escrow_remaining,
            expiration: Number(data.state?.expiration) < Number(row.current_expiration)
                ? data.state.expiration : row.current_expiration,
            payment_limits: strictLimits(data.state?.payment_limits, row.payment_limits),
            closing: row.closing ?? data.state?.closing,
        },
    };
}

// Tells a dispenser that is newer than the last one a shortened list holds.
function pastList(data, body) {
    return missesSome(body)
        && Number(data.action_index) > Number(dispenserRows(body).at(-1)?.action_index ?? 0);
}

/**
 * Judges a dispenser by what its page read and by the newer list of its address.
 *
 * `shown` is the dispenser as it stands now. `judged` is the answer that speaks most against
 * a payment, and `sale` its verdict: 'yes' only when both answers and their join say so. A list
 * that does not hold the dispenser as the page shows it leaves the dispenser unchecked. `beyond`
 * tells that reading again cannot change this, as the list ends before the dispenser.
 */
export function latestAnswer(data, coin, body) {
    const verdict = (row) => ({ judged: row, sale: standing(row, coin).sale });
    if (!body) return { shown: data, beyond: false, ...verdict(data) };
    const row = listedRow(data, body);
    const newer = row ?? { ...data, state: { ...data.state, payment_limits: null } };
    const shown = row ? joined(data, row) : data;
    const [strictest] = [verdict(newer), verdict(data), verdict(shown)]
        .sort((left, right) => STRICTNESS.indexOf(left.sale) - STRICTNESS.indexOf(right.sale));
    return {
        shown,
        beyond: strictest.sale === 'unsure' && pastList(data, body),
        ...strictest,
    };
}
