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
 **********************************************************************/

import { CHAINS, coinOnChain } from '../../api/networks.js';

const CONSENSUS_ACTIONS = new Set(['ANCHOR', 'PRICE', 'ATTEST', 'XPOLICY', 'LIST_SHARE']);

function hasValue(value) {
    return value !== null && value !== undefined && value !== '';
}

function formatAmount(value) {
    if (!hasValue(value)) return '';
    const parts = String(value).split('.');
    if (parts[0].length >= 4) {
        parts[0] = parts[0].replace(/(\d)(?=(\d{3})+$)/g, '$1,');
    }
    return parts.join('.');
}

function formatInteger(value) {
    const parts = String(value).split('.');
    parts[0] = parts[0].replace(/(\d)(?=(\d{3})+$)/g, '$1,');
    return parts[0];
}

function humanize(action) {
    return String(action)
        .toLowerCase()
        .split('_')
        .map((word, index) => index === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word)
        .join(' ');
}

function networkLabel(network) {
    if (!hasValue(network)) return '';
    const value = String(network);
    return value.charAt(0).toUpperCase() + value.slice(1);
}

function attestBatchLabel(info) {
    let version;
    try {
        version = Number(hasValue(info.version) ? info.version : info.action_format);
    } catch {
        return null;
    }

    if (version === 5) {
        const raw = [info.batch_window_start, info.batch_window_end, info.batch_row_count];
        if (raw.some((value) => !hasValue(value))) return null;

        let values;
        try {
            values = raw.map(Number);
        } catch {
            return null;
        }
        if (values.some((value) => !Number.isFinite(value))) return null;

        let start;
        let end;
        try {
            start = new Date(values[0] * 1000).toISOString().slice(0, 16).replace('T', ' ');
            end = new Date(values[1] * 1000).toISOString().slice(0, 16).replace('T', ' ');
        } catch {
            return null;
        }
        return `Batch ${start} to ${end} UTC (${values[2]} response${values[2] === 1 ? '' : 's'})`;
    }

    if (version === 6) {
        const raw = [
            info.batch_chunk_index === undefined ? info.chunk_index : info.batch_chunk_index,
            info.batch_total_chunks === undefined ? info.total_chunks : info.batch_total_chunks,
        ];
        if (raw.some((value) => !hasValue(value))) return null;

        let values;
        try {
            values = raw.map(Number);
        } catch {
            return null;
        }
        if (values.some((value) => !Number.isFinite(value))) return null;
        return `Batch continuation (chunk ${values[0] + 1} of ${values[1]})`;
    }

    return null;
}

function describeAnchor(info, coin) {
    if (info.anchor_version_undecoded) return [{ text: 'Anchor (version not decoded)' }];
    const archive = hasValue(info.chunk_index) && hasValue(info.total_chunks);
    const scope = archive
        ? (hasValue(info.network) ? String(info.network) : '')
        : networkLabel(info.network);
    let text = `${scope ? `${scope} ` : ''}checkpoint`;
    if (hasValue(info.checkpoint_seq)) text += ` #${formatInteger(info.checkpoint_seq)}`;
    if (!archive) return [{ text }];
    const chunk = ` (chunk ${Number(info.chunk_index) + 1} of ${info.total_chunks})`;
    if (!hasValue(info.anchored_block_index)) return [{ text: text + chunk }];
    const block = { block: info.anchored_block_index };
    const chain = hasValue(info.chain) ? coinOnChain(coin, info.chain) : coin;
    if (chain !== coin) block.coin = chain;
    return [{ text: `${text} at block ` }, block, { text: chunk }];
}

// The token of a price is on the chain the price names, which can differ from the page.
function pricedToken(info, coin) {
    const token = { amount: '', tick: String(info.tick) };
    const chain = info.own_coin ?? info.coin;
    const own = CHAINS.includes(chain) ? coinOnChain(coin, chain) : null;
    if (own !== null && own !== coin) token.coin = own;
    return token;
}

function describePrice(info, coin) {
    if (hasValue(info.batch_first_round) && hasValue(info.batch_last_round)) {
        const roundCount = hasValue(info.round_count) ? Number(info.round_count) : null;
        let text = `Rounds ${formatInteger(info.batch_first_round)}-${formatInteger(info.batch_last_round)}`;
        if (roundCount !== null) {
            text += ` (${formatInteger(roundCount)} round${roundCount === 1 ? '' : 's'})`;
        }
        return [{ text }];
    }

    if (hasValue(info.tick) || hasValue(info.fiat)) {
        const tail = `/${hasValue(info.fiat) ? String(info.fiat) : ''} = ${formatAmount(info.value)}`;
        return hasValue(info.tick)
            ? [pricedToken(info, coin), { text: tail }]
            : [{ text: tail }];
    }

    if (hasValue(info.round_number)) {
        let text = `Round ${formatInteger(info.round_number)}`;
        if (hasValue(info.pair_count)) text += ` (${formatInteger(info.pair_count)} pairs)`;
        return [{ text }];
    }

    return [{ text: 'Price' }];
}

/**
 * @typedef {{text: string} | {amount: string, tick: string} | {address: string} |
 *   {tx: string} | {action_index: string | number} | {badge: string}} ActionDetailSegment
 */

/**
 * Describes an action rendered by the legacy consensus action group.
 *
 * @param {string} action
 * @param {Record<string, *>} info
 * @param {string} coin
 * @returns {ActionDetailSegment[] | null}
 */
export function describeConsensus(action, info, coin) {
    if (!CONSENSUS_ACTIONS.has(action)) return null;

    const details = info && typeof info === 'object' ? info : {};
    if (action === 'ANCHOR') return describeAnchor(details, coin);
    if (action === 'PRICE') return describePrice(details, coin);
    if (action === 'ATTEST') return [{ text: attestBatchLabel(details) ?? humanize(action) }];
    if (action === 'XPOLICY') {
        return [{ text: details.bridge_kind === 'refused'
            ? 'Policy snapshot (XPOLICY), refused, not applied'
            : 'Policy snapshot (XPOLICY)' }];
    }
    return [{ text: 'Shared list version (LIST_SHARE)' }];
}
