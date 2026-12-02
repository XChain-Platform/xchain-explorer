// Copyright (c) 2025-2026 Dankest, LLC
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
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { describeContract } from '../../../src/actions/details/contract.js';

const LEGACY_SOURCE = readFileSync(
    resolve(process.cwd(), 'src/content/js/xchain/action_detail.js'),
    'utf8'
);

const REAL_ROWS = [
    {
        action: 'DESTROY', action_format: 1, action_index: 4242, source: 'addr-1',
        tick: 'AAA', amount: '1.00000000', block_index: 100, timestamp: 1700000000,
        tx_hash: 'hash', tx_index: 7, memo: 'first', status: 'valid',
    },
    { action: 'STAKE', action_index: 3, status: 'valid', amount: '5', target_contract_index: 77 },
    { action: 'UNSTAKE', action_index: 800, amount: '500', cooldown_end_block: 1500, status: 'valid' },
    {
        action: 'DELEGATE', action_format: 0, action_index: 499, source: 'bc1qsource',
        signing_pubkey: 'a'.repeat(64), target_contract_index: null, tick: null,
        activation_block: 968000, deactivation_block: null, block_index: 968000,
        timestamp: 1790000000, tx_hash: 'aa', tx_index: 87, status: 'valid',
    },
    { action: 'COLLECT', action_index: 100, tick: 'XCHAIN', amount: '25', status: 'valid' },
    { action: 'SLASH', action_index: 901, amount: '1', capability: 'validator', status: 'valid' },
    {
        action: 'DEPLOY', action_format: 2, action_index: 300, code_hash: 'c48a',
        cooldown_blocks: 10, status: 'valid',
    },
    {
        action: 'EXECUTE', action_index: 100, method_name: 'transfer', gas_used: 1000,
        contract_index: 5, status: 'valid',
    },
    {
        action: 'DEPOSIT', action_index: 100, tick: 'XCHAIN', amount: '100',
        contract_index: 5, status: 'valid',
    },
    {
        action: 'WITHDRAW', action_index: 100, tick: 'XCHAIN', amount: '100',
        contract_index: 5, status: 'valid',
    },
    { action: 'VOTE', action_index: 700, vote_kind: 'poll', status: 'valid' },
];

const BRANCH_ROWS = [
    { action: 'DESTROY', leg_count: 3, mixed_tokens: true, leg_total: null },
    { action: 'DESTROY', tick: 'AAA', leg_count: 3, mixed_tokens: false, leg_total: '1234' },
    { action: 'STAKE', amount: '1234', target_contract_index: null },
    { action: 'UNSTAKE', amount: '1234', target_contract_index: 88, cooldown_end_block: 9876 },
    { action: 'DELEGATE', action_format: 1, target_contract_index: 9 },
    { action: 'DELEGATE', action_format: 2, target_contract_index: null },
    { action: 'DELEGATE', action_format: 3, target_contract_index: 9 },
    { action: 'SLASH', amount: '1000', capability: null },
    { action: 'DEPLOY', action_format: 4, action_index: 306, chunk_index: 2, total_chunks: 5 },
    { action: 'DEPLOY', action_format: 4, action_index: 306, chunk_index: null, total_chunks: null },
    { action: 'EXECUTE', method_name: '<inspect>', contract_index: 12 },
    { action: 'VOTE', vote_kind: null },
];

function isNull(value) {
    return value === null || value === undefined || value === '';
}

function formatAmount(value) {
    if (isNull(value)) return '';
    const parts = String(value).split('.');
    if (parts[0].length >= 4) parts[0] = parts[0].replace(/(\d)(?=(\d{3})+$)/g, '$1,');
    return parts.join('.');
}

function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/[&<>"']/g, (character) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
}

function legacyDetails(action, info) {
    const context = {
        XC: { coin: 'BTC' },
        isNull,
        escapeHtml,
        formatAmount,
        tokenUrl: (coin, tick) => `/${coin}/token/${encodeURIComponent(String(tick))}`,
        formatLink: (href, value) => `<a href="${href}">${value}</a>`,
        formatLinkAmount(href, value, icon, amount) {
            let html = '';
            if (!isNull(amount)) html += formatAmount(amount);
            if (!isNull(value)) html += ` <a href="${href}">${value}</a>`;
            return html;
        },
    };
    vm.runInNewContext(LEGACY_SOURCE, context);
    return context.getActionDetails(action, info);
}

function htmlText(html) {
    const template = document.createElement('template');
    template.innerHTML = html;
    return template.content.textContent;
}

function joined(segments) {
    return segments.map((segment) => {
        if (Object.hasOwn(segment, 'text')) return segment.text;
        if (Object.hasOwn(segment, 'amount')) {
            const tick = isNull(segment.tick) ? '' : ` ${segment.tick}`;
            return formatAmount(segment.amount) + tick;
        }
        if (Object.hasOwn(segment, 'address')) return String(segment.address);
        if (Object.hasOwn(segment, 'tx')) return String(segment.tx);
        if (Object.hasOwn(segment, 'action_index')) return String(segment.action_index);
        return String(segment.badge);
    }).join('');
}

function expectParity(row) {
    const segments = describeContract(row.action, row, 'BTC');
    expect(segments).not.toBeNull();
    expect(joined(segments)).toBe(htmlText(legacyDetails(row.action, row)));
    expect(segments.every((segment) => {
        const shape = Object.keys(segment).sort().join(',');
        return ['action_index', 'address', 'amount,tick', 'badge', 'text', 'tx'].includes(shape);
    })).toBe(true);
}

describe('describeContract legacy parity', () => {
    for (const row of REAL_ROWS) {
        it(`matches the real ${row.action} action row`, () => {
            expectParity(row);
        });
    }

    it.each(BRANCH_ROWS)('matches the legacy branch for $action %#', (row) => {
        expectParity(row);
    });

    it('uses semantic amount and action index segments', () => {
        expect(describeContract('DEPOSIT', {
            amount: '100', tick: 'XCHAIN', contract_index: 5,
        }, 'BTC')).toEqual([
            { amount: '100', tick: 'XCHAIN' },
            { text: ' into contract ' },
            { action_index: 5 },
        ]);
    });

    it('returns null for an action owned by another group', () => {
        expect(describeContract('SEND', { amount: '1', tick: 'XCHAIN' }, 'BTC')).toBeNull();
    });
});
