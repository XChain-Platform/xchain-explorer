// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { describeBasic } from '../../../src/actions/details/basic.js';

const LEGACY_SOURCE = fs.readFileSync(
    path.resolve(process.cwd(), 'src/content/js/xchain/action_detail.js'),
    'utf8'
);
const GOLDEN = JSON.parse(fs.readFileSync(
    path.resolve(process.cwd(), 'test/fixtures/action-detail-golden.json'),
    'utf8'
));

function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/[&<>"']/g, (character) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
}

function legacyAmount(value) {
    if (value === null || value === undefined || value === '') return '';
    const parts = String(value).split('.');
    if (parts[0].length >= 4) parts[0] = parts[0].replace(/(\d)(?=(\d{3})+$)/g, '$1,');
    return parts.join('.');
}

function legacyRenderer() {
    const context = {
        XC: {
            coin: 'TBTC',
            dispenser_preferences: { 1: 'Owner only', 2: 'Anyone' },
        },
        bcmul: (left, right) => (Number(left) * Number(right)).toFixed(2),
        escapeHtml,
        formatAmount: legacyAmount,
        formatLink: (_url, label) => escapeHtml(label),
        formatLinkAmount: (_url, label, _tick, value) => (
            `${legacyAmount(value)} ${escapeHtml(label)}`
        ),
        isNull: (value) => value === null || value === undefined || value === '',
        isNumeric: (value) => !Number.isNaN(parseFloat(value)) && Number.isFinite(Number(value)),
        tokenUrl: (coin, tick) => `/${coin}/token/${encodeURIComponent(String(tick))}`,
    };
    vm.createContext(context);
    vm.runInContext(LEGACY_SOURCE, context);
    return context.getActionDetails;
}

const getLegacyDetails = legacyRenderer();

function fixture(action, fields) {
    return { ...GOLDEN.captures[action].rows.result, ...fields };
}

function decodeEntities(value) {
    return value.replace(/&lt;|&gt;|&quot;|&#39;|&amp;/g, (entity) => ({
        '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&amp;': '&'
    })[entity]);
}

function oldText(action, info) {
    return decodeEntities(getLegacyDetails(action, info).replace(/<\/?b>/g, ''));
}

function joined(segments) {
    return segments.map((segment) => {
        if (Object.hasOwn(segment, 'text')) return segment.text;
        if (Object.hasOwn(segment, 'amount')) {
            const value = segment.amount == null || segment.amount === ''
                ? ''
                : `${legacyAmount(segment.amount)} `;
            return `${value}${segment.tick ?? ''}`;
        }
        if (Object.hasOwn(segment, 'action_index')) return String(segment.action_index);
        if (Object.hasOwn(segment, 'address')) return String(segment.address);
        if (Object.hasOwn(segment, 'tx')) return String(segment.tx);
        if (Object.hasOwn(segment, 'badge')) return String(segment.badge);
        throw new Error(`Unknown segment ${JSON.stringify(segment)}`);
    }).join('');
}

const CASES = [
    ['ADDRESS preferences', 'ADDRESS', fixture('ADDRESS', {
        fee_preference: 1, require_memo: 1, dispenser_preference: 2,
    })],
    ['ADDRESS controller bind', 'ADDRESS', fixture('ADDRESS', {
        action_format: 1, action_class: 'spend', unbind: 0, controller: 1787,
    })],
    ['AIRDROP', 'AIRDROP', fixture('AIRDROP', {
        tick: 'TESTTOK', amount: '10.00000000', list_action_index: 5,
    })],
    ['AIRDROP multi-leg', 'AIRDROP', fixture('AIRDROP', {
        tick: 'TESTTOK', leg_count: 2, leg_total: '15.00000000', mixed_tokens: false,
    })],
    ['BROADCAST message', 'BROADCAST', fixture('BROADCAST', {
        action_format: 0, message: '<status> ready & waiting',
    })],
    ['BROADCAST oracle', 'BROADCAST', fixture('BROADCAST', {
        action_format: 1, message: 'BTC-USD', value: '84860', broadcast_fee: '0.01',
    })],
    ['BROADCAST feed', 'BROADCAST', fixture('BROADCAST', {
        action_format: 2, message: 'BTC-USD hourly', broadcast_fee: '0.025',
    })],
    ['BROADCAST result', 'BROADCAST', fixture('BROADCAST', {
        action_format: 3, broadcast_action_index: 41, value: '84860',
    })],
    ['CALLBACK', 'CALLBACK', fixture('CALLBACK', {
        tick: 'TESTTOK', callback_tick: 'NEWTOKEN', callback_amount: '100',
    })],
    ['DIVIDEND', 'DIVIDEND', fixture('DIVIDEND', {
        dividend_tick: 'XCHAIN', tick: 'TESTTOK', amount: '1000',
    })],
];

describe('describeBasic legacy parity', () => {
    it.each(CASES)('%s', (_name, action, info) => {
        expect(joined(describeBasic(action, info, 'TBTC'))).toBe(oldText(action, info));
    });

    it('returns semantic segments for linked values', () => {
        const info = fixture('AIRDROP', {
            tick: 'TESTTOK', amount: '10', list_action_index: 5,
        });
        expect(describeBasic('AIRDROP', info, 'TBTC')).toEqual([
            { amount: '10', tick: 'TESTTOK' },
            { text: ' to List ' },
            { action_index: 5 },
        ]);
    });

    it('uses a token segment without an amount for the CALLBACK source token', () => {
        const info = fixture('CALLBACK', {
            tick: 'TESTTOK', callback_tick: 'NEWTOKEN', callback_amount: '100',
        });
        expect(describeBasic('CALLBACK', info, 'TBTC')[0]).toEqual({
            amount: null,
            tick: 'TESTTOK',
        });
    });

    it('returns null for an action owned by another group', () => {
        expect(describeBasic('SEND', fixture('AIRDROP'), 'TBTC')).toBeNull();
    });
});
