// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { describeSystem } from '../../../src/actions/details/system.js';

const SYSTEM_SOURCE = readFileSync(
    resolve(process.cwd(), 'src/content/js/xchain/action_system_summaries.js'),
    'utf8',
);
const MARKER_SOURCE = readFileSync(
    resolve(process.cwd(), 'src/content/js/xchain/action_markers.js'),
    'utf8',
);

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

function legacyRenderers() {
    return Function(
        'isNull',
        'formatLink',
        'formatLinkAmount',
        'tokenUrl',
        'escapeHtml',
        'numeral',
        `${SYSTEM_SOURCE}\n${MARKER_SOURCE}\nreturn {`
            + ' system: actionDetail_renderSystemActions,'
            + ' markers: actionDetail_renderStructureMarkers };',
    )(
        (value) => value === null || value === undefined || value === '',
        (url, text) => `<a href="${escapeHtml(url)}">${escapeHtml(text)}</a>`,
        (url, text, icon, amount) => `${amount} <a href="${escapeHtml(url)}">${escapeHtml(text)}</a>`,
        (coin, tick) => `/${coin}/token/${encodeURIComponent(String(tick))}`,
        escapeHtml,
        (value) => ({
            format: () => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Number(value)),
        }),
    );
}

const legacy = legacyRenderers();

function oldText(action, info) {
    let html = legacy.system('', action, info, 'TDOGE');
    html = legacy.markers(html, action, info, 'TDOGE');
    const holder = document.createElement('div');
    holder.innerHTML = html;
    return holder.textContent;
}

function joined(segments) {
    return (segments ?? []).map((segment) => {
        if ('text' in segment) return segment.text;
        if ('amount' in segment) {
            const amount = segment.amount === null ? '' : `${segment.amount} `;
            return `${amount}${segment.tick}`;
        }
        if ('action_index' in segment) return String(segment.action_index);
        if ('badge' in segment) return ` ${segment.badge} `;
        return '';
    }).join('');
}

const SYSTEM_ROWS = [
    ['BET_EXPIRE', {
        action: 'BET_EXPIRE',
        action_index: 1196,
        feed_action_index: 1193,
        tick: 'XCHAIN',
        refund_count: 3,
        refund_amount: '400.00000003',
    }],
    ['ROLLCALL', {
        action: 'ROLLCALL',
        action_index: 9,
        epoch_height: 4200,
    }],
    ['XBRIDGE', {
        action: 'XBRIDGE',
        action_index: 77,
        tick: 'DANK',
        dest_chain: 'DOGE',
        dest_address: '<b>Ddest</b>',
        bridge_kind: 'transfer',
    }],
    ['COINPAY_EXPIRE', {
        action: 'COINPAY_EXPIRE',
        action_index: 78,
        obligation_action_index: 77,
    }],
];

const MARKER_ROWS = [
    ['SEND', { action: 'SEND', action_index: 2059, leg_count: 4 }],
    ['DESTROY', { action: 'DESTROY', action_index: 2062, leg_count: 2 }],
    ['AIRDROP', { action: 'AIRDROP', action_index: 2070, leg_count: 3 }],
    ['BATCH', { action: 'BATCH', action_index: 166, member_count: 3 }],
    ['SEND', { action: 'SEND', action_index: 167, parent_batch_action_index: 166 }],
];

describe('describeSystem legacy parity', () => {
    it.each(SYSTEM_ROWS)('matches the old %s summary text', (action, info) => {
        expect(joined(describeSystem(action, info, 'TDOGE'))).toBe(oldText(action, info));
    });

    it.each(MARKER_ROWS)('matches the old %s structure marker text', (action, info) => {
        expect(joined(describeSystem(action, info, 'TDOGE'))).toBe(oldText(action, info));
    });
});

describe('describeSystem segments', () => {
    it('keeps bridge token and external destination text semantic and DOM-free', () => {
        expect(describeSystem('XBRIDGE', SYSTEM_ROWS[2][1], 'TDOGE')).toEqual([
            { text: 'Bridge ' },
            { amount: null, tick: 'DANK' },
            { text: ' ' },
            { text: 'to DOGE' },
            { text: ' <b>Ddest</b>' },
            { text: ' (transfer)' },
        ]);
    });

    it('returns trailing badge count segments in legacy order', () => {
        expect(describeSystem('SEND', {
            action_index: 2059,
            leg_count: 4,
            member_count: 3,
            parent_batch_action_index: 166,
        }, 'TDOGE')).toEqual([
            { badge: '4 recipients' },
            { badge: '3 actions' },
            { text: ' in batch #' },
            { action_index: 166 },
        ]);
    });

    it('returns null for sparse, unrelated, and non-object details', () => {
        expect(describeSystem('BET_EXPIRE', {}, 'TDOGE')).toBeNull();
        expect(describeSystem('SEND', { tick: 'DANK' }, 'TDOGE')).toBeNull();
        expect(describeSystem('BATCH', false, 'TDOGE')).toBeNull();
    });
});
