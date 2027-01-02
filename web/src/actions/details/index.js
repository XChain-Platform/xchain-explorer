// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { refusedField } from '../../links/fieldLinks.js';
import { describeBasic } from './basic.js';
import { describeConsensus } from './consensus.js';
import { describeContract } from './contract.js';
import { describeMarket } from './market.js';
import { describeMessage } from './message.js';
import { describeSystem } from './system.js';

const DETAIL_GROUPS = [
    describeBasic,
    describeMarket,
    describeMessage,
    describeContract,
    describeConsensus,
];

const SYSTEM_SUMMARIES = new Set(['BET_EXPIRE', 'ROLLCALL', 'XBRIDGE', 'COINPAY_EXPIRE']);

function present(value) {
    return value !== null && value !== undefined && value !== '';
}

function hasVisibleContent(segments) {
    return Array.isArray(segments) && segments.some((segment) => {
        if (!segment || typeof segment !== 'object') return false;
        if (Object.hasOwn(segment, 'text')) return present(segment.text);
        if (Object.hasOwn(segment, 'amount')) {
            return present(segment.amount) || present(segment.tick);
        }
        return ['address', 'tx', 'action_index', 'contract', 'block', 'badge']
            .some((key) => Object.hasOwn(segment, key) && present(segment[key]));
    });
}

function hasSystemSummary(action, info) {
    if (!SYSTEM_SUMMARIES.has(action)) return false;
    if (action === 'BET_EXPIRE') return present(info.feed_action_index);
    if (action === 'ROLLCALL') return present(info.epoch_height);
    if (action === 'XBRIDGE') return present(info.dest_chain);
    return present(info.obligation_action_index);
}

function humanize(action) {
    return String(action ?? '')
        .toLowerCase()
        .split('_')
        .map((word, index) => (
            index === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word
        ))
        .join(' ');
}

function withSendSource(action, info, segments) {
    if (action !== 'SEND' || !present(info.source) || Array.isArray(info.sends)) {
        return segments;
    }
    return [
        { address: info.source },
        { text: ' sent ' },
        ...segments,
    ];
}

// Takes the link off a token or address the answer reports as naming nothing.
function withoutRefused(segments, info) {
    const name = refusedField(info);
    const value = name === null ? null : info[name];
    if (!present(value)) return segments;
    const part = name.endsWith('tick') ? 'tick' : 'address';
    return segments.map((segment) => (
        present(segment[part]) && String(segment[part]) === String(value) ? { ...segment, coin: null } : segment
    ));
}

/**
 * @typedef {{text: string} | {amount: unknown, tick: unknown} |
 *   {address: unknown} | {tx: unknown} | {action_index: unknown} |
 *   {badge: unknown}} ActionDetailSegment
 */

/**
 * Describe an action with semantic, renderable segments.
 *
 * @param {string} action Action type.
 * @param {Record<string, unknown> | null | undefined} info Action detail fields.
 * @param {string} coin Coin namespace used by linked segments.
 * @returns {ActionDetailSegment[]} Detail segments.
 */
export function actionDetails(action, info, coin) {
    const fields = info && typeof info === 'object' ? info : {};
    return withoutRefused(describedSegments(action, fields, coin), fields);
}

function describedSegments(action, fields, coin) {
    let segments = null;

    for (const describe of DETAIL_GROUPS) {
        const described = describe(action, fields, coin);
        if (described !== null) {
            segments = hasVisibleContent(described) ? described : null;
            break;
        }
    }

    const system = describeSystem(action, fields, coin);
    if (hasSystemSummary(action, fields) && system !== null) return system;

    const described = segments ?? [{ text: humanize(action) }];
    const base = withSendSource(action, fields, described);
    return system === null ? base : [...base, ...system];
}
