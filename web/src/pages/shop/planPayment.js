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

const DECIMAL = /^(\d+)(?:\.(\d*))?$/;

function decimalParts(value) {
    const match = String(value ?? '').trim().match(DECIMAL);
    if (!match) return null;
    const fraction = match[2] ?? '';
    return {
        integer: BigInt(`${match[1]}${fraction}`),
        scale: fraction.length,
    };
}

function atScale(value, scale) {
    const parts = decimalParts(value);
    if (!parts) return null;
    if (parts.scale <= scale) {
        return parts.integer * (10n ** BigInt(scale - parts.scale));
    }
    const divisor = 10n ** BigInt(parts.scale - scale);
    return parts.integer % divisor === 0n ? parts.integer / divisor : null;
}

function decimalString(integer, scale) {
    if (scale === 0) return integer.toString();
    const digits = integer.toString().padStart(scale + 1, '0');
    const fraction = digits.slice(-scale).replace(/0+$/, '');
    return fraction ? `${digits.slice(0, -scale)}.${fraction}` : digits.slice(0, -scale);
}

function capacity(machine) {
    const give = decimalParts(machine.give_amount);
    const remaining = decimalParts(machine.state?.give_remaining ?? machine.give_escrow);
    if (!give || !remaining || give.integer === 0n) return 0n;

    const numerator = remaining.integer * (10n ** BigInt(give.scale));
    const denominator = give.integer * (10n ** BigInt(remaining.scale));
    return numerator / denominator;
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

function fiatPriced(machine) {
    return machine.fiat_amount !== null
        && machine.fiat_amount !== undefined
        && machine.fiat_amount !== '';
}

export function planPayment(machines, amount, payWith) {
    const requestedDecimals = Number(payWith?.decimals);
    const decimals = Number.isInteger(requestedDecimals) && requestedDecimals >= 0
        ? requestedDecimals
        : 0;
    const payment = atScale(amount, decimals) ?? 0n;
    const code = payWith?.code;
    const fiatSkipped = [];
    const candidates = [];

    for (const machine of Array.isArray(machines) ? machines : []) {
        if (!machine || !active(machine) || paymentCode(machine) !== code) {
            continue;
        }
        if (fiatPriced(machine)) {
            fiatSkipped.push(machine);
            continue;
        }
        const price = atScale(machine.get_amount, decimals);
        const stock = capacity(machine);
        if (price !== null && price > 0n && stock > 0n) {
            candidates.push({ machine, price, stock });
        }
    }

    const ordered = [...candidates].sort(
        (left, right) => compareIndex(left.machine, right.machine),
    );
    const lines = [];
    const used = new Set();
    let left = payment;

    for (const candidate of ordered) {
        if (candidate.price > payment) continue;
        let vends = left / candidate.price;
        if (vends > candidate.stock) vends = candidate.stock;
        if (Number(candidate.machine.give_ownership ?? 0) === 1 && vends > 1n) {
            vends = 1n;
        }
        if (vends === 0n) continue;

        const give = decimalParts(candidate.machine.give_amount);
        const spends = vends * candidate.price;
        left -= spends;
        used.add(candidate.machine);
        lines.push({
            id: candidate.machine.action_index,
            tick: candidate.machine.give_tick,
            vends: vends.toString(),
            gets: decimalString(vends * give.integer, give.scale),
            spends: decimalString(spends, decimals),
        });
    }

    const next = candidates
        .filter(({ machine }) => !used.has(machine))
        .sort((leftCandidate, rightCandidate) => {
            if (leftCandidate.price < rightCandidate.price) return -1;
            if (leftCandidate.price > rightCandidate.price) return 1;
            return compareIndex(leftCandidate.machine, rightCandidate.machine);
        })[0]?.machine ?? null;

    return {
        lines,
        spent: decimalString(payment - left, decimals),
        change: decimalString(left, decimals),
        next,
        fiatSkipped,
    };
}
