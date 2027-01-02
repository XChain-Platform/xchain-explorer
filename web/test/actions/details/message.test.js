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

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

import { describeMessage } from '../../../src/actions/details/message.js';

const LEGACY_SOURCE = readFileSync(
    resolve(process.cwd(), 'src/content/js/xchain/action_detail.js'),
    'utf8',
);
const GOLDEN = JSON.parse(readFileSync(
    resolve(process.cwd(), 'test/fixtures/action-detail-golden.json'),
    'utf8',
));
const ACTIONS = ['MESSAGE', 'MINT', 'SEND', 'SWEEP', 'SLEEP'];

function isNull(value) {
    return value === null || value === undefined || value === '';
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
}

function formatAmount(value) {
    if (isNull(value)) return '';
    const parts = String(value).split('.');
    if (parts[0].length >= 4) parts[0] = parts[0].replace(/(\d)(?=(\d{3})+$)/g, '$1,');
    return parts.join('.');
}

function legacyContext(coin) {
    const formatLink = (_url, text) => `<a>${text ? escapeHtml(text) : ''}</a>`;
    return {
        XC: { coin },
        isNull,
        escapeHtml,
        formatAmount,
        networkCoin: (value) => value,
        tokenUrl: (value, tick) => `/${value}/token/${encodeURIComponent(String(tick))}`,
        formatLink,
        formatLinkAmount: (url, text, icon, amount) => {
            const iconLink = isNull(icon) ? '' : formatLink(url, null);
            const number = isNull(amount) ? '' : formatAmount(amount);
            const tickLink = isNull(text) ? '' : ` ${formatLink(url, text)}`;
            return iconLink + number + tickLink;
        },
        bcadd: (left, right) => String(Number(left) + Number(right)),
        numeral: (value) => ({ format: () => formatAmount(value) }),
        nullToBlank: (value) => isNull(value) ? '' : value,
    };
}

function htmlText(html) {
    return String(html)
        .replace(/<[^>]*>/g, '')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&');
}

function legacyText(action, info, coin = 'BTC') {
    const context = legacyContext(coin);
    vm.runInNewContext(LEGACY_SOURCE, context);
    return htmlText(context.getActionDetails(action, info));
}

function segmentText(segments) {
    return segments.map((segment) => {
        if ('text' in segment) return segment.text;
        if ('address' in segment) return isNull(segment.address) ? '' : String(segment.address);
        if ('amount' in segment) {
            const amount = isNull(segment.amount) ? '' : formatAmount(segment.amount);
            const tick = isNull(segment.tick) ? '' : String(segment.tick);
            return amount + (amount && tick ? ' ' : '') + tick;
        }
        if ('tx' in segment) return String(segment.tx);
        if ('action_index' in segment) return String(segment.action_index);
        if ('badge' in segment) return String(segment.badge);
        throw new TypeError(`unknown detail segment: ${JSON.stringify(segment)}`);
    }).join('');
}

describe('describeMessage legacy parity', () => {
    it.each(ACTIONS)('matches getActionDetails text for the captured %s row', (action) => {
        const info = GOLDEN.captures[action].rows.result;
        expect(segmentText(describeMessage(action, info, 'BTC'))).toBe(legacyText(action, info));
    });
});

describe('describeMessage segments', () => {
    it('returns null for an action owned by another group', () => {
        expect(describeMessage('ISSUE', { tick: 'TEST' }, 'BTC')).toBeNull();
    });

    it.each([0, 1])('describes MESSAGE format %i as a key exchange', (actionFormat) => {
        expect(describeMessage('MESSAGE', {
            action_format: actionFormat,
            coin: 'LTC',
            destination: 'ltc-destination',
        }, 'BTC')).toEqual([
            { text: 'Encryption key exchange with ' },
            { address: 'ltc-destination', coin: 'LTC' },
        ]);
    });

    it('keeps plaintext as text and treats a missing format as encrypted', () => {
        expect(describeMessage('MESSAGE', {
            action_format: 3,
            plaintext_message: '<hello & goodbye>',
        }, 'BTC')).toEqual([{ text: '<hello & goodbye>' }]);
        expect(segmentText(describeMessage('MESSAGE', {
            encryption_method: 1,
            destination: 'bc1-destination',
        }, 'BTC'))).toBe('Encrypted message to bc1-destination');
    });

    it('keeps MINT and a one-recipient nested SEND structured', () => {
        expect(describeMessage('MINT', { amount: '200', tick: 'XCHAIN' }, 'BTC'))
            .toEqual([{ amount: '200', tick: 'XCHAIN' }]);
        expect(describeMessage('SEND', {
            sends: [{ amount: '100', tick: 'TEST', destination: 'recipient' }],
        }, 'BTC')).toEqual([
            { amount: '100', tick: 'TEST' },
            { text: ' to ' },
            { address: 'recipient' },
        ]);
    });

    it('summarizes same-token and mixed-token recipient lists', () => {
        const same = { sends: [
            { amount: '100.25', tick: 'TEST', destination: 'one' },
            { amount: '49.75', tick: 'TEST', destination: 'two' },
        ] };
        const mixed = { sends: [
            { amount: '1', tick: 'ONE', destination: 'one' },
            { amount: '2', tick: 'TWO', destination: 'two' },
        ] };
        expect(segmentText(describeMessage('SEND', same, 'BTC'))).toBe('150 TEST to 2 recipients');
        expect(segmentText(describeMessage('SEND', mixed, 'BTC'))).toBe('Multiple tokens to 2 recipients');
    });

    it('uses declared multi-leg totals before nested SEND rows', () => {
        expect(describeMessage('SEND', {
            leg_count: 2,
            leg_total: '500',
            tick: 'TEST',
            sends: [{ amount: '1', tick: 'OTHER', destination: 'recipient' }],
        }, 'BTC')).toEqual([
            { amount: '500', tick: 'TEST' },
            { text: ' to ' },
        ]);
        expect(segmentText(describeMessage('SEND', {
            leg_count: 2,
            mixed_tokens: true,
        }, 'BTC'))).toBe('Multiple tokens to ');
        expect(segmentText(describeMessage('SEND', {
            legs_total: 1_000,
            leg_total: '48330',
            mixed_tokens: false,
            tick: 'TEST',
            sends: [{ amount: '1', tick: 'TEST', destination: 'recipient' }],
        }, 'BTC'))).toBe('48,330 TEST to ');
    });

    it('describes SWEEP endpoints and every SLEEP resume mode', () => {
        expect(describeMessage('SWEEP', { source: 'from', destination: 'to' }, 'BTC')).toEqual([
            { address: 'from' }, { text: ' to ' }, { address: 'to' },
        ]);
        expect(segmentText(describeMessage('SLEEP', { type: 1, resume_block: -1 }, 'BTC')))
            .toBe('Address Indefinitely');
        expect(segmentText(describeMessage('SLEEP', { type: 2, tick: 'TEST', resume_block: 0 }, 'BTC')))
            .toBe('TEST Immediately');
        expect(segmentText(describeMessage('SLEEP', { type: 1, resume_block: 12345 }, 'BTC')))
            .toBe('Address until block 12,345');
    });
});
