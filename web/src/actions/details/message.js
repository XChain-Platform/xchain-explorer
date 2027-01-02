/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

/** @typedef {{ text: string } | { amount: unknown, tick: unknown } | { address: unknown }} DetailSegment */

import { coinOnChain } from '../../api/networks.js';
import { isMined } from '../../links/fieldLinks.js';

const MESSAGE_ACTIONS = new Set(['MESSAGE', 'MINT', 'SEND', 'SWEEP', 'SLEEP']);
const DECIMAL = /^(-?)(\d+)(?:\.(\d+))?$/;

function isNull(value) {
    return value === null || value === undefined || value === '';
}

function decimalParts(value) {
    const match = String(isNull(value) ? 0 : value).match(DECIMAL);
    if (!match) return { integer: 0n, scale: 0 };
    const fraction = match[3] || '';
    return {
        integer: BigInt(`${match[1]}${match[2]}${fraction}`),
        scale: fraction.length,
    };
}

function sumAmounts(rows) {
    const parts = rows.map(({ amount }) => decimalParts(amount));
    const scale = parts.reduce((largest, part) => Math.max(largest, part.scale), 0);
    const total = parts.reduce((sum, part) => (
        sum + part.integer * (10n ** BigInt(scale - part.scale))
    ), 0n);
    const negative = total < 0n;
    let digits = (negative ? -total : total).toString().padStart(scale + 1, '0');
    if (scale) digits = `${digits.slice(0, -scale)}.${digits.slice(-scale)}`.replace(/\.?0+$/, '');
    return `${negative ? '-' : ''}${digits}`;
}

function legTotalLead(info, joiner) {
    const legCount = Number(info.leg_count ?? info.legs_total);
    if (!(legCount > 1 && (info.mixed_tokens === true || !isNull(info.leg_total)))) {
        return null;
    }
    if (info.mixed_tokens === true) return [{ text: `Multiple tokens ${joiner} ` }];
    return [{ amount: info.leg_total, tick: info.tick }, { text: ` ${joiner} ` }];
}

function describeSend(info) {
    const sends = isNull(info.tick) && isNull(info.destination) && Array.isArray(info.sends)
        ? info.sends
        : null;
    const lead = legTotalLead(info, 'to');
    if (lead !== null) return lead;
    if (sends && sends.length > 1) {
        const sameTick = sends.every((send) => send.tick == sends[0].tick);
        const amount = sameTick
            ? [{ amount: sumAmounts(sends), tick: sends[0].tick }, { text: ' to ' }]
            : [{ text: 'Multiple tokens to ' }];
        return [...amount, { text: `${sends.length} recipients` }];
    }
    const send = sends && sends.length === 1 ? sends[0] : info;
    return [
        { amount: send.amount, tick: send.tick },
        { text: ' to ' },
        { address: send.destination },
    ];
}

function describeSleep(info, coin) {
    const subject = info.type == 1
        ? [{ text: 'Address' }]
        : info.type == 2
            ? [{ amount: null, tick: info.tick }]
            : [];
    if (Number(info.resume_block) === -1) return [...subject, { text: ' Indefinitely' }];
    if (Number(info.resume_block) === 0) return [...subject, { text: ' Immediately' }];
    if (!isMined(info.resume_block, info, coin)) {
        return [...subject, { text: ` until block ${formatNumber(info.resume_block)}` }];
    }
    return [...subject, { text: ' until block ' }, { block: info.resume_block }];
}

function formatNumber(value) {
    if (isNull(value)) return '';
    const [integer, ...fraction] = String(value).split('.');
    return [integer.replace(/(\d)(?=(\d{3})+$)/g, '$1,'), ...fraction].join('.');
}

/**
 * Describe a MESSAGE, MINT, SEND, SWEEP, or SLEEP action without producing HTML.
 *
 * @param {string} action action name
 * @param {Record<string, any>} info action detail fields
 * @param {string} coin page coin
 * @returns {DetailSegment[] | null} structured detail segments, or null for another group
 */
export function describeMessage(action, info, coin) {
    if (!MESSAGE_ACTIONS.has(action)) return null;
    const recipient = { address: info.destination };
    const chain = info.own_coin ?? info.coin;
    if (action === 'MESSAGE' && !isNull(chain)) {
        const other = coinOnChain(coin, chain);
        if (other !== coin) recipient.coin = other;
    }
    if (action === 'MESSAGE') {
        if (!isNull(info.action_format) && [0, 1].includes(Number(info.action_format))) {
            return [{ text: 'Encryption key exchange with ' }, recipient];
        }
        if (info.plaintext_message) return [{ text: String(info.plaintext_message) }];
        return [{ text: 'Encrypted message to ' }, recipient];
    }
    if (action === 'MINT') return [{ amount: info.amount, tick: info.tick }];
    if (action === 'SEND') return describeSend(info);
    if (action === 'SWEEP') {
        return [{ address: info.source }, { text: ' to ' }, { address: info.destination }];
    }
    return describeSleep(info, coin);
}
