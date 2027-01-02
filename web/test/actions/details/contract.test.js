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

const ACTION_DETAIL_GOLDEN = JSON.parse(readFileSync(
    resolve(process.cwd(), 'test/fixtures/action-detail-golden.json'),
    'utf8'
));

const CONTRACT_ACTIONS = [
    'DESTROY', 'STAKE', 'UNSTAKE', 'DELEGATE', 'COLLECT', 'SLASH',
    'DEPLOY', 'EXECUTE', 'DEPOSIT', 'WITHDRAW', 'VOTE',
];

const FIXTURE_ROWS = CONTRACT_ACTIONS.map((action) => ({
    action,
    info: ACTION_DETAIL_GOLDEN.captures[action].rows.result,
}));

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
        if (Object.hasOwn(segment, 'contract')) return String(segment.contract);
        return String(segment.badge);
    }).join('');
}

function expectParity(action, info) {
    const segments = describeContract(action, info, 'BTC');
    expect(segments).not.toBeNull();
    expect(joined(segments)).toBe(htmlText(legacyDetails(action, info)));
    expect(segments.every((segment) => {
        const shape = Object.keys(segment).sort().join(',');
        return ['action_index', 'address', 'amount,tick', 'badge', 'contract', 'text', 'tx'].includes(shape);
    })).toBe(true);
}

describe('describeContract legacy parity', () => {
    for (const { action, info } of FIXTURE_ROWS) {
        it(`matches the captured ${action} action-detail row`, () => {
            expectParity(action, info);
        });
    }

    it.each(BRANCH_ROWS)('matches the legacy branch for $action %#', (row) => {
        expectParity(row.action, row);
    });

    it('uses semantic amount and contract segments', () => {
        expect(describeContract('DEPOSIT', {
            amount: '100', tick: 'XCHAIN', contract_index: 5,
        }, 'BTC')).toEqual([
            { amount: '100', tick: 'XCHAIN' },
            { text: ' into contract ' },
            { contract: 5 },
        ]);
    });

    it('returns null for an action owned by another group', () => {
        expect(describeContract('SEND', { amount: '1', tick: 'XCHAIN' }, 'BTC')).toBeNull();
    });
});
