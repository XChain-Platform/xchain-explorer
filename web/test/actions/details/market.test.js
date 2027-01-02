// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { describeMarket } from '../../../src/actions/details/market.js';

const LEGACY_SOURCE = readFileSync(
    resolve(process.cwd(), 'src/content/js/xchain/action_detail.js'),
    'utf8',
);
const MANIFEST = JSON.parse(readFileSync(
    resolve(process.cwd(), 'test/fixtures/action-manifest.json'),
    'utf8',
));

const OFFER_ACTIONS = [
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
];
const MARKET_ACTIONS = [...OFFER_ACTIONS, 'FILE', 'ISSUE', 'LINK', 'LIST', 'BET'];

function extractFunction(source, name) {
    const start = source.indexOf(`function ${name}(`);
    if (start < 0) throw new Error(`legacy function not found: ${name}`);
    const brace = source.indexOf('{', start);
    let depth = 0;
    for (let index = brace; index < source.length; index += 1) {
        if (source[index] === '{') depth += 1;
        if (source[index] === '}') depth -= 1;
        if (depth === 0) return source.slice(start, index + 1);
    }
    throw new Error(`legacy function is incomplete: ${name}`);
}

function formatAmount(value) {
    if (value === null || value === undefined || value === '') return '';
    const parts = String(value).split('.');
    if (parts[0].length >= 4) {
        parts[0] = parts[0].replace(/(\d)(?=(\d{3})+$)/g, '$1,');
    }
    return parts.join('.');
}

function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/[&<>"']/g, (character) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
    })[character]);
}

const legacyContext = {
    XC: {
        coin: 'TBTC',
        list_types: { 1: 'Token', 2: 'Address', 3: 'Union' },
    },
    escapeHtml,
    formatAmount,
    formatCoinLegAmount(pageCoin, legCoin, tick, amount) {
        if (tick === null || tick === undefined || tick === '') {
            const amountText = formatAmount(amount);
            const coinText = legCoin === null || legCoin === undefined || legCoin === ''
                ? ''
                : String(legCoin);
            return [amountText, coinText].filter(Boolean).join(' ') || '-';
        }
        return `${formatAmount(amount)} <a>${escapeHtml(tick)}</a>`;
    },
    formatLink(url, text) {
        return `<a href="${escapeHtml(url)}">${escapeHtml(text)}</a>`;
    },
    formatLinkAmount(url, text, icon, amount) {
        return `${formatAmount(amount)} <a href="${escapeHtml(url)}">${escapeHtml(text)}</a>`;
    },
    isNull(value) {
        return value === null || value === undefined || value === '';
    },
    networkCoin(value) {
        return value;
    },
    tokenUrl(coin, tick) {
        return `/${coin}/token/${encodeURIComponent(String(tick))}`;
    },
};
vm.runInNewContext(
    extractFunction(LEGACY_SOURCE, 'actionDetail_renderMarketActions'),
    legacyContext,
);

function htmlText(html) {
    const entities = {
        '&amp;': '&',
        '&lt;': '<',
        '&gt;': '>',
        '&quot;': '"',
        '&#39;': "'",
    };
    return String(html)
        .replace(/<[^>]*>/g, '')
        .replace(/&(amp|lt|gt|quot|#39);/g, (entity) => entities[entity]);
}

function legacyDescription(action, info, coin = 'TBTC') {
    return htmlText(legacyContext.actionDetail_renderMarketActions('', action, info, coin));
}

function joined(segments) {
    return segments.map((segment) => {
        if ('text' in segment) return segment.text;
        if ('amount' in segment) {
            const amount = formatAmount(segment.amount);
            return amount ? `${amount} ${segment.tick}` : String(segment.tick ?? '');
        }
        if ('action_index' in segment) return String(segment.action_index ?? '');
        throw new Error(`unknown segment: ${JSON.stringify(segment)}`);
    }).join('');
}

function rowFor(action) {
    const manifestRow = { action, ...MANIFEST.actions[action] };
    if (OFFER_ACTIONS.includes(action)) {
        return {
            ...manifestRow,
            give_coin: 'BTC',
            give_tick: 'ALPHA',
            give_amount: '1234',
            get_coin: 'DOGE',
            get_tick: null,
            get_amount: '5000',
        };
    }
    if (action === 'FILE') {
        return { ...manifestRow, type: 'text/<json>', name: 'a&b', title: 'A "title"' };
    }
    if (action === 'ISSUE') return { ...manifestRow, tick: 'ALPHA' };
    if (action === 'LINK') {
        return {
            ...manifestRow,
            coin1: 'BTC',
            coin1_action_index: 101,
            coin2: 'DOGE',
            coin2_action_index: 202,
        };
    }
    if (action === 'LIST') return { ...manifestRow, action_format: 0, edit: 0, type: 2 };
    return { ...manifestRow, action_format: 2, tick: 'ALPHA', amount: '2500' };
}

describe('describeMarket legacy parity', () => {
    const manifestActions = MARKET_ACTIONS.filter((action) => MANIFEST.actions[action]);

    it('covers every canonical action owned by the legacy market group', () => {
        expect(manifestActions).toEqual(MARKET_ACTIONS);
    });

    it.each(manifestActions)('matches legacy text for a real %s action name', (action) => {
        const row = rowFor(action);
        expect(joined(describeMarket(action, row, 'TBTC'))).toBe(
            legacyDescription(action, row),
        );
    });

    it.each([
        [{ action_format: 0, edit: 0, type: 1 }],
        [{ action_format: 1, edit: 1, type: 2 }],
        [{ action_format: 1, edit: 2, type: 3 }],
        [{ action_format: 2, edit: 0, type: 1 }],
        [{ action_format: 3, edit: 0, type: 2 }],
        [{ action_format: 4, edit: 0, type: 99 }],
        [{ action_format: 5, edit: 0, type: 3 }],
    ])('matches the legacy LIST wording for %j', (info) => {
        expect(joined(describeMarket('LIST', info, 'TBTC'))).toBe(
            legacyDescription('LIST', info),
        );
    });

    it.each([
        { action_format: 0 },
        { action_format: 1 },
        { action_format: 2, tick: 'ALPHA', amount: '1000' },
        { action_format: 2, tick: null, amount: '1000' },
        { action_format: 3 },
        { action_format: 4 },
        { action_format: null },
    ])('matches the legacy BET wording for %j', (info) => {
        expect(joined(describeMarket('BET', info, 'TBTC'))).toBe(
            legacyDescription('BET', info),
        );
    });
});

describe('describeMarket segments', () => {
    it('returns null without claiming another action group', () => {
        expect(describeMarket('SEND', { amount: '1' }, 'TBTC')).toBeNull();
    });

    it('uses typed token, native coin, and action index segments without HTML', () => {
        expect(describeMarket('ORDER', rowFor('ORDER'), 'TBTC')).toEqual([
            { amount: '1234', tick: 'ALPHA' },
            { text: ' for ' },
            { text: '5,000 DOGE' },
        ]);
        expect(describeMarket('LINK', rowFor('LINK'), 'TBTC')).toEqual([
            { text: 'BTC action ' },
            { action_index: 101 },
            { text: ' to DOGE action ' },
            { action_index: 202, coin: 'TDOGE' },
        ]);
        expect(JSON.stringify(describeMarket('FILE', rowFor('FILE'), 'TBTC'))).not.toContain('<a');
    });

    it('falls native legs back to the page coin and preserves an empty leg as a dash', () => {
        expect(describeMarket('SWAP', {
            give_tick: null,
            give_amount: '42',
            get_tick: null,
            get_amount: null,
        }, 'TLTC')).toEqual([
            { text: '42 TLTC' },
            { text: ' for ' },
            { text: 'TLTC' },
        ]);
        expect(describeMarket('SWAP', {
            give_tick: null,
            give_amount: null,
            give_coin: null,
            get_tick: null,
            get_amount: null,
            get_coin: null,
        }, null)).toEqual([
            { text: '-' },
            { text: ' for ' },
            { text: '-' },
        ]);
    });
});
