// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { coinOnChain } from '../../api/networks.js';

const OFFER_ACTIONS = new Set([
    'DISPENSER',
    'DISPENSE',
    'DISPENSER_CLOSE',
    'DISPENSER_CANCEL',
    'DISPENSER_EXPIRE',
    'DISPENSER_EDIT',
    'SWAP',
    'SWAP_MATCH',
    'SWAP_CANCEL',
    'SWAP_EXPIRE',
    'SWAP_EDIT',
    'ORDER',
    'ORDER_MATCH',
    'ORDER_CANCEL',
    'ORDER_EXPIRE',
    'ORDER_EDIT',
]);

const MARKET_ACTIONS = new Set([
    ...OFFER_ACTIONS,
    'FILE',
    'ISSUE',
    'LINK',
    'LIST',
    'BET',
]);

const LIST_TYPES = {
    1: 'Token',
    2: 'Address',
    3: 'Union',
};

function isNull(value) {
    return value === null || value === undefined || value === '';
}

function plain(value) {
    return value === null || value === undefined ? '' : String(value);
}

function formatAmount(value) {
    if (isNull(value)) return '';
    const parts = String(value).split('.');
    if (parts[0].length >= 4) {
        parts[0] = parts[0].replace(/(\d)(?=(\d{3})+$)/g, '$1,');
    }
    return parts.join('.');
}

function nativeLeg(amount, coin) {
    const amountText = formatAmount(amount);
    const coinText = isNull(coin) ? '' : String(coin);
    const value = [amountText, coinText].filter(Boolean).join(' ');
    return { text: value || '-' };
}

function offerLeg(info, side, coin) {
    const tick = info[`${side}_tick`];
    const amount = info[`${side}_amount`];
    const chain = info[`${side}_coin`];
    if (isNull(tick)) return nativeLeg(amount, chain || coin);
    return onChain({ amount, tick }, coin, chain);
}

// Names the chain of a segment where it is not the chain of the page.
function onChain(segment, coin, chain) {
    if (isNull(chain)) return segment;
    const other = coinOnChain(coin, chain);
    return other === coin ? segment : { ...segment, coin: other };
}

function describeOffer(info, coin) {
    return [
        offerLeg(info, 'give', coin),
        { text: ' for ' },
        offerLeg(info, 'get', coin),
    ];
}

function describeLink(info, coin) {
    return [
        { text: `${plain(info.coin1)} action ` },
        onChain({ action_index: info.coin1_action_index }, coin, info.coin1),
        { text: ` to ${plain(info.coin2)} action ` },
        onChain({ action_index: info.coin2_action_index }, coin, info.coin2),
    ];
}

function describeList(info) {
    const format = isNull(info.action_format) ? null : Number(info.action_format);
    const operation = format === 2
        ? 'Share'
        : format === 3
            ? 'Transfer'
            : info.edit
                ? info.edit == 1 ? 'Add to' : 'Remove from'
                : 'Create';
    const type = LIST_TYPES[info.type] || 'Unknown';
    const text = format === 5
        ? `Update ${type} List metadata`
        : `${operation} ${type} List`;
    return [{ text }];
}

function describeBet(info) {
    const format = isNull(info.action_format) ? null : Number(info.action_format);
    const shapes = {
        0: 'Create bet feed',
        1: 'Cancel bet feed',
        3: 'Resolve bet feed',
        4: 'Edit bet feed lists',
    };
    if (format === 2) {
        if (isNull(info.tick) || isNull(info.amount)) return [{ text: 'Wager' }];
        return [{ text: 'Wager ' }, { amount: info.amount, tick: info.tick }];
    }
    return [{ text: format !== null && shapes[format] ? shapes[format] : '' }];
}

/**
 * @typedef {{ text: string } | { amount: unknown, tick: unknown } |
 *   { action_index: unknown }} ActionDetailSegment
 */

/**
 * Describe a market, file, issue, link, list, or bet action without HTML.
 *
 * @param {string} action
 * @param {Record<string, *>} info
 * @param {string} coin
 * @returns {ActionDetailSegment[] | null}
 */
export function describeMarket(action, info, coin) {
    if (!MARKET_ACTIONS.has(action)) return null;
    if (OFFER_ACTIONS.has(action)) return describeOffer(info, coin);
    if (action === 'FILE') {
        return [{ text: `${plain(info.type)} - ${plain(info.name)} - ${plain(info.title)}` }];
    }
    if (action === 'ISSUE') return [{ amount: null, tick: info.tick }];
    if (action === 'LINK') return describeLink(info, coin);
    if (action === 'LIST') return describeList(info);
    return describeBet(info);
}
