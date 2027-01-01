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
 *********************************************************************/

import { calculationDoubt, decimalParts, fiatPriced, MOST_DECIMALS, oraclePriced } from '../../dispenser/dispenser.js';

// The most purchases one payment makes at one dispenser, as the chain counts them.
const MOST_PURCHASES = BigInt(Number.MAX_SAFE_INTEGER);

function atScale(value, scale) {
    const parts = decimalParts(value);
    if (!parts) return null;
    if (parts.scale <= scale) {
        return parts.integer * (10n ** BigInt(scale - parts.scale));
    }
    const divisor = 10n ** BigInt(parts.scale - scale);
    return parts.integer % divisor === 0n ? parts.integer / divisor : null;
}

/** Writes a whole number of the smallest units as a plain decimal, without zeros at its end. */
export function decimalString(integer, scale) {
    if (scale === 0) return integer.toString();
    const digits = integer.toString().padStart(scale + 1, '0');
    const fraction = digits.slice(-scale).replace(/0+$/, '');
    return fraction ? `${digits.slice(0, -scale)}.${fraction}` : digits.slice(0, -scale);
}

function sellsOwnership(machine) {
    return Number(machine.give_ownership ?? 0) === 1;
}

// Counts the purchases one payment can make at a dispenser, or null where nobody can tell.
function capacity(machine) {
    if (sellsOwnership(machine)) return 1n;
    const give = decimalParts(machine.give_amount);
    const remaining = decimalParts(machine.state?.give_remaining ?? machine.give_escrow);
    if (!give || !remaining || give.integer === 0n) return null;

    const numerator = remaining.integer * (10n ** BigInt(give.scale));
    const denominator = give.integer * (10n ** BigInt(remaining.scale));
    const stock = numerator / denominator;
    return stock < MOST_PURCHASES ? stock : MOST_PURCHASES;
}

function indexValue(machine) {
    const value = String(machine.action_index ?? '');
    return /^\d+$/.test(value) ? BigInt(value) : null;
}

function compareIndex(left, right) {
    const leftIndex = indexValue(left);
    const rightIndex = indexValue(right);
    if (leftIndex !== null && rightIndex !== null) {
        if (leftIndex < rightIndex) return -1;
        if (leftIndex > rightIndex) return 1;
        return 0;
    }
    return String(left.action_index ?? '').localeCompare(String(right.action_index ?? ''));
}

function active(machine) {
    const status = String(machine.state?.status ?? machine.current_status ?? machine.status ?? '')
        .toLowerCase();
    return status === 'open' || status === 'cancelling';
}

function paymentCode(machine) {
    return machine.get_tick || machine.get_coin || '';
}

// Tells whether a payment gets as far as a dispenser whose answer is not known.
function reaches(candidate, payment, left) {
    if (left === 0n) return false;
    if (fiatPriced(candidate.machine) || candidate.price === null) return true;
    return candidate.price <= payment && candidate.price <= left;
}

// Answers how finely the chain divides what is paid with, or null where nobody said.
function decimalsOf(payWith) {
    const decimals = Number(payWith?.decimals ?? NaN);
    return Number.isInteger(decimals) && decimals >= 0 && decimals <= MOST_DECIMALS ? decimals : null;
}

/**
 * Names the smallest payment that gets past every older dispenser to one of them, or null.
 *
 * It goes back from the wanted dispenser to the oldest. `needed` is what has to be left after a
 * dispenser. One that costs no more than that would take from it, so it must be bought out
 * first; a dearer one leaves it alone. Each dispenser is looked at once, whatever its stock.
 */
export function amountToReach(machines, target, payWith) {
    const decimals = decimalsOf(payWith);
    const price = decimals === null ? null : atScale(target.get_amount, decimals);
    if (price === null || price <= 0n) return null;
    const newestFirst = machines
        .filter((machine) => active(machine) && paymentCode(machine) === payWith.code
            && compareIndex(machine, target) < 0)
        .sort((left, right) => compareIndex(right, left));
    let needed = price;
    for (const machine of newestFirst) {
        const other = atScale(machine.get_amount, decimals);
        if (other !== null && other > 0n && other <= needed) needed += other * (capacity(machine) ?? 0n);
    }
    return decimalString(needed, decimals);
}

/**
 * Spends one payment the way the chain does: one dispenser after the other, oldest first.
 *
 * Every line is certain. `uncertain` names the first dispenser the payment reaches whose
 * answer cannot be calculated (`machine` is null for dispensers nobody read), and nothing
 * after it is counted. Then `sureUpTo` is the largest payment up to this one that does not get
 * to it. `unchecked` is there and true while nobody knows how finely the chain
 * divides what is paid with: then nothing can be said about any amount.
 */
export function planPayment(machines, amount, payWith, {
    doubtOf = (machine) => calculationDoubt(machine), missing = false,
} = {}) {
    const decimals = decimalsOf(payWith);
    if (decimals === null) return { lines: [], spent: '0', change: '0', uncertain: null, unchecked: true };
    const payment = atScale(amount, decimals) ?? 0n;
    const ordered = (Array.isArray(machines) ? machines : [])
        .filter((machine) => machine && active(machine) && paymentCode(machine) === payWith?.code)
        .map((machine) => {
            const price = atScale(machine.get_amount, decimals);
            const stock = capacity(machine);
            return {
                machine, price, stock, doubt: doubtOf(machine) ?? (price === null || stock === null ? 'may not sell' : null),
            };
        })
        .filter(({ doubt, price, stock }) => doubt || (price > 0n && stock > 0n))
        .sort((left, right) => compareIndex(left.machine, right.machine));
    const lines = [];
    let uncertain = null;
    let below = 0n;
    let left = payment;

    for (const candidate of ordered) {
        if (candidate.doubt) {
            if (!reaches(candidate, payment, left)) continue;
            uncertain = { machine: candidate.machine, doubt: candidate.doubt };
            if (!fiatPriced(candidate.machine) && candidate.price > 0n) below = candidate.price - 1n;
            break;
        }
        if (candidate.price > payment) continue;
        let vends = left / candidate.price;
        if (vends > candidate.stock) vends = candidate.stock;
        if (vends === 0n) continue;

        const ownership = sellsOwnership(candidate.machine);
        const give = ownership ? null : decimalParts(candidate.machine.give_amount);
        const spends = vends * candidate.price;
        left -= spends;
        lines.push({
            id: candidate.machine.action_index,
            tick: candidate.machine.give_tick,
            vends: vends.toString(),
            gets: ownership ? 'Ownership of' : decimalString(vends * give.integer, give.scale),
            ...(ownership ? { ownership } : {}),
            spends: decimalString(spends, decimals),
        });
    }
    if (!uncertain && missing && left > 0n) uncertain = { machine: null, doubt: null };

    return {
        lines,
        spent: decimalString(payment - left, decimals),
        change: decimalString(left, decimals),
        uncertain,
        ...(uncertain ? { sureUpTo: decimalString(payment - left + below, decimals) } : {}),
    };
}

/**
 * Plans a payment and decides whether its result is sure.
 *
 * This is the one rule for it: `sure` is true only while it is known what the amount buys for
 * everybody. `beyond` tells that the payment can reach dispensers nobody read.
 */
export function judgePayment(machines, amount, payWith, { coin, missing = false } = {}) {
    const plan = planPayment(machines, amount, payWith, {
        doubtOf: (machine) => calculationDoubt(machine, coin), missing,
    });
    return {
        ...plan,
        beyond: plan.uncertain?.machine === null,
        sure: !plan.unchecked && !plan.uncertain && plan.lines.length > 0,
    };
}

// Writes an amount without zeros that say nothing.
function plainAmount(amount) {
    const [whole, fraction = ''] = amount.trim().split('.');
    const decimals = fraction.replace(/0+$/, '');
    return `${whole.replace(/^0+(?=\d)/, '')}${decimals ? `.${decimals}` : ''}`;
}

/**
 * Names the amount to ask for in words and the one for the code, both null without a sure result.
 *
 * A wallet reads the amount of a code as coin, so an amount of a token stays out of it.
 */
export function amountsToAsk(plan, amount, { token }) {
    const exact = plan.sure ? plainAmount(amount) : null;
    return { exact, inCode: token ? null : exact };
}

/** Names the largest payment up to `amount` whose result is sure, without a rest, or nothing. */
export function largestSure(amount, planFor) {
    let plan = planFor(amount);
    while (plan.uncertain) plan = planFor(plan.sureUpTo);
    return plan.lines.length > 0 ? plan.spent : '';
}

function decimalLessThan(left, right) {
    const leftParts = decimalParts(left);
    const rightParts = decimalParts(right);
    if (!leftParts || !rightParts) return String(left).localeCompare(String(right)) < 0;
    const scale = Math.max(leftParts.scale, rightParts.scale);
    const leftInteger = leftParts.integer * (10n ** BigInt(scale - leftParts.scale));
    const rightInteger = rightParts.integer * (10n ** BigInt(scale - rightParts.scale));
    return leftInteger < rightInteger;
}

/** Names the prices in one currency that are fixed, the smallest first. */
export function fixedPrices(machines) {
    return machines
        .filter((machine) => !fiatPriced(machine))
        .map(({ get_amount: amount }) => (decimalParts(amount) ? plainAmount(String(amount)) : String(amount ?? '')))
        .sort((left, right) => (decimalLessThan(left, right) ? -1 : Number(decimalLessThan(right, left))));
}

/** Picks the smallest price whose result is sure, or nothing when none is. */
export function smallestSure(machines, planFor) {
    return fixedPrices(machines).find((price) => planFor(price).sure) ?? '';
}

/** Names the dispenser with the lowest price in a currency, those with an oracle price last, or null. */
export function lowestQuote(machines) {
    return machines.filter(fiatPriced).sort((left, right) => Number(oraclePriced(left)) - Number(oraclePriced(right))
        || (decimalLessThan(left.fiat_amount, right.fiat_amount) ? -1 : Number(decimalLessThan(right.fiat_amount, left.fiat_amount)))
    )[0] ?? null;
}
