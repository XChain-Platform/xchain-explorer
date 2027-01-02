// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

/**
 * @typedef {{ text: string }
 *   | { amount: unknown, tick: unknown }
 *   | { action_index: unknown }
 *   | { badge: string }} DetailSegment
 */

import { coinOnChain } from '../../api/networks.js';

function isAbsent(value) {
    return value === null || value === undefined || value === '';
}

function betExpireSegments(info) {
    if (isAbsent(info.feed_action_index)) return null;
    const segments = [
        { text: 'Expired bet feed ' },
        { action_index: info.feed_action_index },
    ];
    if (!isAbsent(info.refund_count)) {
        const count = Number(info.refund_count);
        segments.push({ text: `, ${count} refund${count === 1 ? '' : 's'}` });
        if (count > 0 && !isAbsent(info.tick) && !isAbsent(info.refund_amount)) {
            segments.push(
                { text: ' totalling ' },
                { amount: info.refund_amount, tick: info.tick },
            );
        }
    }
    return segments;
}

function bridgeSegments(info, coin) {
    if (isAbsent(info.dest_chain)) return null;
    const segments = [{ text: 'Bridge ' }];
    if (!isAbsent(info.tick)) {
        segments.push({ amount: null, tick: info.tick }, { text: ' ' });
    }
    segments.push({ text: `to ${String(info.dest_chain)}` });
    if (!isAbsent(info.dest_address)) {
        segments.push(
            { text: ' ' },
            { address: info.dest_address, coin: coinOnChain(coin, info.dest_chain) },
        );
    }
    if (!isAbsent(info.bridge_kind)) segments.push({ text: ` (${String(info.bridge_kind)})` });
    return segments;
}

function summarySegments(action, info, coin) {
    if (action === 'BET_EXPIRE') return betExpireSegments(info);
    if (action === 'ROLLCALL') {
        return isAbsent(info.epoch_height)
            ? null
            : [
                { text: 'Roll call for epoch ' },
                { block: info.epoch_height, coin: coinOnChain(coin, 'BTC') },
            ];
    }
    if (action === 'XBRIDGE') return bridgeSegments(info, coin);
    if (action === 'COINPAY_EXPIRE') {
        return isAbsent(info.obligation_action_index)
            ? null
            : [
                { text: 'Expired obligation ' },
                { action_index: info.obligation_action_index },
            ];
    }
    return null;
}

function markerSegments(action, info) {
    const segments = [];
    const legs = Number(info.leg_count);
    const members = Number(info.member_count);
    if (legs > 1) {
        const noun = action === 'SEND' ? 'recipients' : 'legs';
        segments.push({ badge: `${legs} ${noun}` });
    }
    if (members > 0) segments.push({ badge: `${members} actions` });
    if (!isAbsent(info.parent_batch_action_index)) {
        segments.push(
            { text: ' in batch #' },
            { action_index: info.parent_batch_action_index },
        );
    }
    return segments;
}

/**
 * Describe system actions and append structural count markers.
 *
 * @param {string} action
 * @param {Record<string, unknown> | null | false} info
 * @param {string} coin
 * @returns {DetailSegment[] | null}
 */
export function describeSystem(action, info, coin) {
    if (!info || typeof info !== 'object') return null;
    const summary = summarySegments(action, info, coin);
    const markers = markerSegments(action, info, coin);
    if (!summary && markers.length === 0) return null;
    return [...(summary ?? []), ...markers];
}
