// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const BASIC_ACTIONS = new Set(['ADDRESS', 'AIRDROP', 'BROADCAST', 'CALLBACK', 'DIVIDEND']);
const DISPENSER_PREFERENCES = Object.freeze({ 1: 'Owner only', 2: 'Anyone' });

function amount(amountValue, tick) {
    return { amount: amountValue, tick };
}

function text(value) {
    return { text: String(value ?? '') };
}

function legacyAmount(value) {
    if (value === null || value === undefined || value === '') return '';
    const parts = String(value).split('.');
    if (parts[0].length >= 4) {
        parts[0] = parts[0].replace(/(\d)(?=(\d{3})+$)/g, '$1,');
    }
    return parts.join('.');
}

function isNumeric(value) {
    return !Number.isNaN(parseFloat(value)) && Number.isFinite(Number(value));
}

function percent(value) {
    return (Number(value) * 100).toFixed(2);
}

function describeAddress(info) {
    if (info.action_format == 1) {
        const verb = info.unbind == 1 ? 'Unbind' : 'Bind';
        const segments = [text(`${verb} ${String(info.action_class || '-')}`)];
        if (info.controller != null) {
            segments.push(text(' '), { action_index: info.controller });
        }
        return segments;
    }

    const preference = info.fee_preference == 1 ? 'Destroy' : 'Donate';
    const memo = info.require_memo == 1 ? 'True' : 'False';
    const dispenser = info.dispenser_preference
        ? DISPENSER_PREFERENCES[info.dispenser_preference]
        : 'Not set';
    return [text(`Fee Preference: ${preference}; Require Memo: ${memo}; Dispenser Preference: ${dispenser}`)];
}

function describeAirdrop(info) {
    const hasLegTotal = info.leg_total !== null
        && info.leg_total !== undefined
        && info.leg_total !== '';
    if (Number(info.leg_count) > 1 && (info.mixed_tokens === true || hasLegTotal)) {
        return info.mixed_tokens === true
            ? [text('Multiple tokens across ')]
            : [amount(info.leg_total, info.tick), text(' across ')];
    }
    return [
        amount(info.amount, info.tick),
        text(' to List '),
        { action_index: info.list_action_index },
    ];
}

function broadcastFee(info) {
    return isNumeric(info.broadcast_fee)
        ? [text(` Fee: ${percent(info.broadcast_fee)}%`)]
        : [];
}

function describeBroadcast(info) {
    const fee = broadcastFee(info);
    if (info.action_format == 0) return [text(info.message)];
    if (info.action_format == 1) {
        return [text(`Oracle: ${info.message ?? ''} = ${legacyAmount(info.value)}`), ...fee];
    }
    if (info.action_format == 2) return [text(`Feed: ${info.message ?? ''}`), ...fee];
    if (info.action_format == 3) {
        return [
            text('Feed Results: '),
            { action_index: info.broadcast_action_index },
            text(` Result: ${String(info.value)}`),
        ];
    }
    return [];
}

/**
 * Describe an action from the legacy basic action family without producing HTML.
 *
 * @param {string} action Action type.
 * @param {Record<string, *>} info Action detail fields.
 * @param {string} coin Coin namespace used when the segments are rendered.
 * @returns {Array<Record<string, *>> | null} Detail segments, or null for another family.
 */
export function describeBasic(action, info, coin) {
    if (!BASIC_ACTIONS.has(action)) return null;
    if (action === 'ADDRESS') return describeAddress(info);
    if (action === 'AIRDROP') return describeAirdrop(info);
    if (action === 'BROADCAST') return describeBroadcast(info);
    if (action === 'CALLBACK') {
        return [amount(null, info.tick), text(' for '), amount(info.callback_amount, info.callback_tick)];
    }
    if (action === 'DIVIDEND') {
        return [amount(info.amount, info.dividend_tick), text(' per '), amount(1, info.tick)];
    }
    return null;
}
