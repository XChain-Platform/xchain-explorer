// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { baseOf } from '../api/networks.js';
import { amt, int } from '../parts/format.js';
import { closingBadge, closingText, severalClosingText, TIME_OVER_TEXT, timeIsOver } from './closing.js';

// Longer numbers than any amount on the chain count as unreadable, so no sum takes long.
const DECIMAL = /^(\d{1,60})(?:\.(\d{0,80}))?$/;
const BECH32 = /^(?:bc|tb|bcrt|ltc|tltc|rltc)1/i;
export const COIN_DECIMALS = 8;
// The most decimals a token can have.
export const MOST_DECIMALS = 18;
const LIST_OWNERS = Object.freeze(['give_tick', 'get_tick', 'dispenser']);
const BLOCKERS = Object.freeze([...LIST_OWNERS, 'ownership']);
const OPEN_STATES = new Set(['open', 'cancelling']);
const HOUR = 3600;
const SOON_HOURS = 24;
const OLD_DATA_HOURS = 3;
const OLD_PAGE_MINUTES = 10;
const FEW_LEFT = 5n;
// How many dispensers a warning about several of them names.
const NAMED = 3;
const CLOSED_STATES = Object.freeze({
    expired: 'This dispenser is expired.',
    cancelled: 'This dispenser is cancelled.',
    empty: 'This dispenser is empty.',
});

const UNCHECKED = 'This dispenser could not be checked.';

export const COIN_WAITING_TEXT = 'Waiting coin payments are not shown here.';

// Names several dispensers in a few words, however many they are.
function namedTogether(rows) {
    const named = rows.slice(0, NAMED).map(({ action_index: index }) => `#${index}`);
    const more = rows.length - named.length;
    return more > 0
        ? `Dispensers ${named.join(', ')} and ${more} more`
        : `Dispensers ${named.slice(0, -1).join(', ')} and ${named.at(-1)}`;
}

// Says for the dispensers a payment goes to which of them close soon, in one sentence for all.
export function cancellingCautions(rows, coin) {
    const closing = rows.filter(beingCancelled);
    if (closing.length > 1) return [severalClosingText(namedTogether(closing), closing, coin)];
    return closing.map((row) => closingText(row, coin, row.action_index));
}

// Says for the dispensers a payment goes to which of them expire within a day.
export function expiringCautions(rows) {
    const ending = rows.filter((row) => expiresText(row));
    if (ending.length > 1) {
        return [`${namedTogether(ending)} expire within a day. A payment confirmed after that buys nothing there.`];
    }
    return ending.map((row) => (
        `Dispenser #${row.action_index} expires in about ${counted(Math.floor(secondsLeft(row) / HOUR), 'hour')}. `
            + 'A payment confirmed after that buys nothing there.'
    ));
}

function present(value) {
    return value !== null && value !== undefined && value !== '';
}

// Reads a number of decimals as the server writes it, or answers null for anything else.
export function readDecimals(value) {
    const decimals = /^\d{1,2}$/.test(String(value ?? '')) ? Number(value) : null;
    return decimals !== null && decimals <= MOST_DECIMALS ? decimals : null;
}

// Splits a plain decimal into its digits and its number of decimals, or answers null.
export function decimalParts(value) {
    const match = String(value ?? '').trim().match(DECIMAL);
    if (!match) return null;
    const fraction = match[2] ?? '';
    return { integer: BigInt(`${match[1]}${fraction}`), scale: fraction.length };
}

export function dispenserPath(coin, index) {
    return `/${encodeURIComponent(coin ?? '')}/dispenser/${encodeURIComponent(index)}`;
}

export function actionPath(coin, index) {
    return `/${encodeURIComponent(coin ?? '')}/action/${encodeURIComponent(index)}`;
}

export function shopPath(coin, address) {
    return `/${encodeURIComponent(coin ?? '')}/shop/${encodeURIComponent(address)}`;
}

// Tells a create that never opened. Lists carry its reason, the summary the bare word.
export function neverOpened(row) {
    return /^invalid/i.test(String(row?.status ?? ''));
}

// Links a dispenser row to its own page, and one that never opened to its transaction.
export function dispenserRowPath(coin, row) {
    return neverOpened(row)
        ? actionPath(coin, row.action_index)
        : dispenserPath(coin, row.action_index);
}

// Names a count with its noun in the right number.
export function counted(count, noun) {
    return `${int(count)} ${noun}${String(count) === '1' ? '' : 's'}`;
}

export function sellsOwnership(row) {
    return Number(row?.give_ownership ?? 0) === 1;
}

// Rejects another action that a typed number can open as a dispenser.
export function isDispenser(row) {
    return !present(row?.action) || row.action === 'DISPENSER';
}

// An oracle price can come without a currency amount, so the code decides too.
export function fiatPriced(row) {
    return present(row?.fiat_code) || present(row?.fiat_amount);
}

// An oracle prices the token itself, and the chain then ignores the currency amount.
export function oraclePriced(row) {
    return fiatPriced(row) && present(row?.oracle_address);
}

// Names a price set in a currency for a list, or null where a coin or token amount is the price.
export function currencyPrice(row) {
    if (!fiatPriced(row)) return null;
    if (oraclePriced(row)) return `Oracle price in ${row.fiat_code}`;
    return `${amt(row.fiat_amount)} ${row.fiat_code ?? ''}`.trim();
}

// Names the coin amount a dollar price needs at a rate, rounded up, or null when unknown.
export function coinForDollars(row, usd) {
    if (!fiatPriced(row) || oraclePriced(row) || row.fiat_code !== 'USD' || row.get_tick) return null;
    const price = decimalParts(row.fiat_amount);
    const rate = decimalParts(usd);
    if (!price || !rate || price.integer === 0n || rate.integer === 0n) return null;
    const numerator = price.integer * (10n ** BigInt(rate.scale + COIN_DECIMALS));
    const denominator = rate.integer * (10n ** BigInt(price.scale));
    const units = (numerator + denominator - 1n) / denominator;
    const digits = units.toString().padStart(COIN_DECIMALS + 1, '0');
    return `${digits.slice(0, -COIN_DECIMALS)}.${digits.slice(-COIN_DECIMALS)}`;
}

export function paymentCode(row) {
    return row?.get_tick || row?.get_coin || '';
}

// Tells a dispenser paid in the chain's own coin, whatever its price is written in.
// Waiting coin payments are not listed, so nobody may count them.
export function paidInCoin(row) {
    return !present(row?.get_tick);
}

// Lists name the payment address `address`, the single read `get_address`.
export function paymentAddress(row) {
    return row?.address ?? row?.get_address ?? null;
}

export function sameAddress(left, right) {
    if (!present(left) || !present(right)) return false;
    const plain = (value) => (BECH32.test(value) ? String(value).toLowerCase() : String(value));
    return plain(left) === plain(right);
}

function lifecycle(row) {
    return String(row?.state?.status ?? row?.current_status ?? '').toLowerCase();
}

// Counts the whole purchases left as a BigInt, or null when the amounts are unusable.
export function purchasesLeft(row) {
    if (sellsOwnership(row)) return OPEN_STATES.has(lifecycle(row)) ? 1n : 0n;
    const give = decimalParts(row?.give_amount);
    const remaining = decimalParts(row?.state?.give_remaining ?? row?.escrow_remaining);
    if (!give || !remaining || give.integer === 0n) return null;
    return (remaining.integer * (10n ** BigInt(give.scale)))
        / (give.integer * (10n ** BigInt(remaining.scale)));
}

function paidOnChain(row, coin) {
    return !present(row?.get_coin) || row.get_coin === coin || row.get_coin === baseOf(coin);
}

// Tells a fixed price that no payment can be exactly as large as.
function pricedTooFine(row) {
    if (fiatPriced(row)) return false;
    const decimals = String(row.get_amount).trim().split('.')[1]?.replace(/0+$/, '').length ?? 0;
    return decimals > (paidInCoin(row) ? COIN_DECIMALS : MOST_DECIMALS);
}

function hasPrice(row) {
    return row.price_stale !== true
        && (fiatPriced(row) || (decimalParts(row.get_amount)?.integer ?? 0n) > 0n);
}

// Reads what holds now from the single read's state or from the list row.
function current(row, stateKey, listKey) {
    return row?.state && Object.hasOwn(row.state, stateKey) ? row.state[stateKey] : row?.[listKey];
}

function paymentLimits(row) {
    return current(row, 'payment_limits', 'payment_limits');
}

// Names whose lists are known to refuse some buyers, also where the rest of the answer is missing.
export function buyerLists(limits) {
    return Array.isArray(limits?.buyers) ? limits.buyers.filter((name) => LIST_OWNERS.includes(name)) : [];
}

// Tells limits that answer everything a payment depends on, each part the way the server writes it.
function limitsKnown(limits) {
    return (limits?.blocked_by === null || BLOCKERS.includes(limits?.blocked_by))
        && typeof limits.changing === 'boolean'
        && Array.isArray(limits.buyers)
        && limits.buyers.every((name) => LIST_OWNERS.includes(name));
}

// Counts the seconds until a dispenser expires: 0 once it has, undefined when nobody said.
// A dispenser without an expiration never matches a payment, so it counts as expired.
function secondsLeft(row) {
    const expiration = current(row, 'expiration', 'current_expiration');
    if (expiration === undefined) return undefined;
    return Math.max(0, Number(expiration ?? 0) - (Date.now() / 1000)) || 0;
}

export function beingCancelled(row) {
    return lifecycle(row) === 'cancelling';
}

// Names whose list decides, so a buyer knows where to look.
function listOwners(row, names) {
    const named = { give_tick: row.give_tick, get_tick: row.get_tick, dispenser: 'this dispenser' };
    const owners = names.map((name) => named[name]);
    return [...new Set(owners)].join(' and ');
}

export function limitsBuyers(row) {
    return buyerLists(paymentLimits(row)).length > 0;
}

function buyersText(row) {
    return `Not everyone may buy here. A list of ${listOwners(row, buyerLists(paymentLimits(row)))} decides who. `
        + 'If your address is not allowed, your payment buys nothing and is not returned.';
}

function expiresText(row) {
    const hours = Math.floor(secondsLeft(row) / HOUR);
    return hours < SOON_HOURS
        && `This dispenser expires in about ${counted(hours, 'hour')}. A payment confirmed after that buys nothing.`;
}

// Collects what holds for every dispenser at an address.
export function addressCautions({ pending, blockTime, loadedAt }) {
    const open = Math.floor(((Date.now() / 1000) - Number(loadedAt)) / 60);
    const age = Math.floor(((Date.now() / 1000) - Number(blockTime)) / HOUR);
    return [
        Number(pending) > 0
            && 'Waiting payments may take what is left. A payment after that buys nothing.',
        present(blockTime) && age >= OLD_DATA_HOURS
            && `The newest block known here is ${counted(age, 'hour')} old. This page may be out of date.`,
        present(loadedAt) && open >= OLD_PAGE_MINUTES
            && `This page was loaded ${counted(open, 'minute')} ago. Reload it before you pay.`,
    ].filter(Boolean);
}

// Says that the last purchases of a dispenser may go to a payment nobody can see here.
function fewLeftText(row) {
    const left = purchasesLeft(row);
    return paidInCoin(row) && left !== null && left <= FEW_LEFT
        && `Only ${counted(left, 'purchase')} ${left === 1n ? 'is' : 'are'} left. `
            + 'Somebody else may be faster, and your payment may then buy nothing.';
}

// Collects what a card says in a word or two, each with the full sentence behind it.
export function dispenserBadges(row, coin) {
    const expires = expiresText(row);
    return [
        limitsBuyers(row) && { text: 'Limited buyers', title: buyersText(row) },
        beingCancelled(row) && { text: closingBadge(row, coin), title: closingText(row, coin), urgent: true },
        expires && {
            text: `Expires in ${Math.floor(secondsLeft(row) / HOUR)} h`, title: expires, urgent: true,
        },
    ].filter(Boolean);
}

// Tells a dispenser that is nearly sold out.
export function fewLeft(row) {
    const left = purchasesLeft(row);
    return left !== null && left <= FEW_LEFT;
}

// Collects what can still turn a payment to this dispenser into nothing.
export function paymentCautions(row, { pending, blockTime, loadedAt }, coin) {
    return [
        limitsBuyers(row) && buyersText(row),
        beingCancelled(row) && closingText(row, coin),
        expiresText(row),
        fewLeftText(row),
        ...addressCautions({ pending: paidInCoin(row) ? 0 : pending, blockTime, loadedAt }),
    ].filter(Boolean);
}

function blockedText(row, by) {
    if (by === 'ownership') return 'This dispenser no longer holds the ownership it sells.';
    return `A list of ${listOwners(row, [by])} blocks the payment address, so nobody can buy.`;
}

function closedReason(row, coin) {
    const state = lifecycle(row);
    if (row?.status !== 'valid' || !isDispenser(row)) return 'This dispenser never opened.';
    if (Object.hasOwn(CLOSED_STATES, state)) return CLOSED_STATES[state];
    if (!OPEN_STATES.has(state)) return 'This dispenser is closed.';
    if (secondsLeft(row) === 0) return CLOSED_STATES.expired;
    if (!paidOnChain(row, coin)) return 'This dispenser takes no payments on this blockchain.';
    return purchasesLeft(row) === 0n ? CLOSED_STATES.empty : null;
}

// Collects why an open dispenser may not answer a payment, though nothing says it will not.
function doubtReason(row, coin) {
    if (beingCancelled(row) && timeIsOver(row, coin)) return TIME_OVER_TEXT;
    const limits = paymentLimits(row);
    const left = secondsLeft(row);
    const code = paymentCode(row);
    if (!limitsKnown(limits) || left === undefined || purchasesLeft(row) === null || !present(paymentAddress(row))
        || typeof code !== 'string' || code === '' || pricedTooFine(row)) {
        return UNCHECKED;
    }
    if (limits.changing) return 'The lists that decide who may buy here are changing.';
    return left < HOUR ? 'This dispenser expires within the hour.' : null;
}

/**
 * Judges what a payment to a dispenser does now.
 *
 * `sale` is 'yes', 'no' or 'unsure', and only 'yes' may be offered. `mayServe` marks a
 * dispenser that can still take a payment before a newer one. `open` marks one that is
 * neither finished nor sold out, so a page owes its reason.
 */
export function standing(row, coin) {
    const closed = closedReason(row, coin);
    if (closed) return { sale: 'no', mayServe: false, open: false, reason: closed };
    const blocked = paymentLimits(row)?.blocked_by;
    if (BLOCKERS.includes(blocked)) return { sale: 'no', mayServe: false, open: true, reason: blockedText(row, blocked) };
    if (!hasPrice(row)) {
        // A fresh price can reach the chain before the payment does.
        return {
            sale: 'no', mayServe: fiatPriced(row), open: true, reason: 'This dispenser has no current price.',
        };
    }
    const doubt = doubtReason(row, coin);
    return doubt
        ? { sale: 'unsure', mayServe: true, open: true, reason: doubt }
        : { sale: 'yes', mayServe: true, open: true, reason: null };
}

// True only for a dispenser that answers a payment on this chain now.
export function takesPayment(row, coin) {
    return standing(row, coin).sale === 'yes';
}

export function dispenserRows(body) {
    if (Array.isArray(body)) return body;
    return Array.isArray(body?.data) ? body.data : [];
}

// Tells an answer that holds fewer open dispensers than the address has.
export function missesSome(body) {
    return Number(body?.total ?? 0) > dispenserRows(body).length;
}

function amountAtMost(left, right) {
    const a = decimalParts(left);
    const b = decimalParts(right);
    if (!a || !b) return true;
    return a.integer * (10n ** BigInt(b.scale)) <= b.integer * (10n ** BigInt(a.scale));
}

// Tells whether an older dispenser paid at the same address can take this payment first.
export function servedAfterOthers(row, rivals) {
    return rivals.some((other) => (
        Number(other.action_index) < Number(row.action_index)
        && paymentCode(other) === paymentCode(row)
        && (fiatPriced(other) || fiatPriced(row) || amountAtMost(other.get_amount, row.get_amount))
    ));
}

// Splits an address's dispensers into those for sale there, those that can take a payment
// there, those open without being for sale, and those for sale that it only owns.
export function dispensersAt(rows, coin, address) {
    const judged = rows.map((row) => ({
        row, ...standing(row, coin), paidHere: sameAddress(paymentAddress(row), address),
    }));
    const pick = (test) => judged.filter(test).map(({ row }) => row);
    return {
        here: pick(({ sale, paidHere }) => sale === 'yes' && paidHere),
        elsewhere: pick(({ sale, paidHere }) => sale === 'yes' && !paidHere),
        rivals: pick(({ mayServe, paidHere }) => mayServe && paidHere),
        heldHere: pick(({ sale, open, paidHere }) => sale !== 'yes' && open && paidHere),
        heldElsewhere: pick(({ sale, open, paidHere }) => sale !== 'yes' && open && !paidHere),
    };
}

// Says why a dispenser is not offered, and what a payment would do.
export function notForSaleText(row, coin) {
    const { mayServe, reason } = standing(row, coin);
    return `${reason} A payment ${mayServe ? 'may' : 'would'} buy nothing.`;
}

// Says in a few words why a payment that reaches a dispenser cannot be calculated, or null.
// Without a coin only its price and its lists are judged.
export function calculationDoubt(row, coin) {
    if (oraclePriced(row)) return 'has an oracle price';
    if (fiatPriced(row)) {
        return `is priced in ${!row.fiat_code || row.fiat_code === 'USD' ? 'dollars' : row.fiat_code}`;
    }
    if (limitsBuyers(row)) return 'sells only to some addresses';
    return coin === undefined || takesPayment(row, coin) ? null : 'may not sell';
}
