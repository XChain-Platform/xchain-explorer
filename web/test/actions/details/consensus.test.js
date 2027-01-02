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

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

import { int } from '../../../src/parts/format.js';
import { describeConsensus } from '../../../src/actions/details/consensus.js';

const COIN = 'DOGE';
const ACTIONS = ['ANCHOR', 'PRICE', 'ATTEST', 'XPOLICY', 'LIST_SHARE'];
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const legacySource = readFileSync(resolve(ROOT, 'src/content/js/xchain/action_detail.js'), 'utf8');
const golden = JSON.parse(readFileSync(resolve(ROOT, 'test/fixtures/action-detail-golden.json'), 'utf8'));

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

function formatAmount(value) {
    if (value === null || value === undefined || value === '') return '';
    const parts = String(value).split('.');
    if (parts[0].length >= 4) parts[0] = parts[0].replace(/(\d)(?=(\d{3})+$)/g, '$1,');
    return parts.join('.');
}

function legacyRenderer() {
    const context = {
        XC: { coin: COIN },
        actionDetailAttestListSummary: () => null,
        escapeHtml,
        formatAmount,
        formatLink: (url, text) => `<a href="${escapeHtml(url)}">${escapeHtml(text)}</a>`,
        isNull: (value) => value === null || value === undefined || value === '',
        nullToBlank: (value) => value === null || value === undefined || value === '' ? '' : value,
        numeral: (value) => ({ format: () => formatAmount(value).split('.')[0] }),
        tokenUrl: (coin, tick) => `/${coin}/token/${tick}`,
    };
    vm.createContext(context);
    vm.runInContext(legacySource, context);
    return context.getActionDetails;
}

const renderLegacy = legacyRenderer();

const recordedAnchor53600 = Object.freeze({
    action: 'ANCHOR',
    action_index: '53600',
    chain: 'BTC',
    checkpoint_seq: '981739',
    network: 'mainnet',
    sections: [
        { chain: 'BTC', block_index: '981733', checkpoint_seq: '981739' },
        { chain: 'DOGE', block_index: '6515013', checkpoint_seq: '981739' },
        { chain: 'LTC', block_index: '3236817', checkpoint_seq: '981739' },
    ],
    version: 3,
});

function htmlTextContent(html) {
    return String(html)
        .replace(/<[^>]*>/g, '')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&');
}

function segmentText(segment) {
    if ('text' in segment) return segment.text;
    if ('amount' in segment) return `${segment.amount}${segment.amount === '' ? '' : ' '}${segment.tick}`;
    if ('address' in segment) return segment.address;
    if ('tx' in segment) return segment.tx;
    if ('action_index' in segment) return String(segment.action_index);
    if ('block' in segment) return int(segment.block);
    return segment.badge;
}

function joined(segments) {
    return segments.map(segmentText).join('');
}

function goldenRow(action) {
    return { ...golden.captures[action].rows.result, action };
}

describe('describeConsensus legacy parity', () => {
    for (const action of ACTIONS) {
        it(`matches the legacy text for the ${action} golden action row`, () => {
            const row = goldenRow(action);
            const actual = describeConsensus(row.action, row, COIN);
            expect(joined(actual)).toBe(htmlTextContent(renderLegacy(row.action, row)));
        });
    }

    const branchRows = [
        { action: 'ANCHOR', chain: 'BTC', network: 'mainnet', checkpoint_seq: 1234,
            anchored_block_index: 5678, chunk_index: 1, total_chunks: 3 },
        { action: 'ANCHOR', chain: 'TESTNET', network: '155000', anchored_block_index: 2,
            anchor_version_undecoded: true },
        { action: 'PRICE', batch_first_round: 1200, batch_last_round: 1202, round_count: 3 },
        { action: 'PRICE', tick: 'XCHAIN', fiat: 'USD', value: '1234.5000' },
        { action: 'PRICE', round_number: 9012, pair_count: 4 },
        { action: 'ATTEST', version: 5, batch_window_start: 1700000000,
            batch_window_end: 1700000060, batch_row_count: 1 },
        { action: 'ATTEST', version: 6, batch_chunk_index: 1, batch_total_chunks: 4 },
        { action: 'XPOLICY', bridge_kind: 'refused' },
    ];

    it.each(branchRows)('matches the legacy text for $action branch data', (row) => {
        expect(joined(describeConsensus(row.action, row, COIN)))
            .toBe(htmlTextContent(renderLegacy(row.action, row)));
    });

    it('keeps oracle ticks as structured token-link segments', () => {
        expect(describeConsensus('PRICE', { tick: 'XCHAIN', fiat: 'USD', value: '1' }, COIN)).toEqual([
            { amount: '', tick: 'XCHAIN' },
            { text: '/USD = 1' },
        ]);
    });

    it('returns null for an action owned by another group', () => {
        expect(describeConsensus('SEND', { tick: 'XCHAIN', amount: '1' }, COIN)).toBeNull();
    });

    it('does not describe an anchor whose version was not decoded as a checkpoint', () => {
        const row = { chain: 'TESTNET', network: '155000', checkpoint_seq: 9, anchor_version_undecoded: true };
        expect(describeConsensus('ANCHOR', row, COIN)).toEqual([{ text: 'Anchor (version not decoded)' }]);
    });

    it('names the recorded mainnet anchor by its own checkpoint', () => {
        expect(joined(describeConsensus('ANCHOR', recordedAnchor53600, COIN)))
            .toBe('Mainnet checkpoint #981,739');
    });

    it('uses the anchor checkpoint for one or several sections', () => {
        expect(joined(describeConsensus('ANCHOR', {
            checkpoint_seq: '981739',
            network: 'mainnet',
            sections: [{ chain: 'BTC', checkpoint_seq: '981739' }],
        }, COIN))).toBe('Mainnet checkpoint #981,739');
    });

    it('uses the anchor checkpoint when split sections carry different sequences', () => {
        expect(joined(describeConsensus('ANCHOR', {
            checkpoint_seq: '981739',
            network: 'testnet',
            sections: [
                { chain: 'DOGE', checkpoint_seq: '981740' },
                { chain: 'XNEW', checkpoint_seq: '981738' },
                { chain: 'BTC', checkpoint_seq: '981739' },
                { chain: 'LTC', checkpoint_seq: '981740' },
            ],
        }, COIN))).toBe('Testnet checkpoint #981,739');
    });

    it('does not use compact summary chain names', () => {
        expect(joined(describeConsensus('ANCHOR', {
            checkpoint_seq: '981739',
            chains: ['LTC', 'BTC'],
            network: 'mainnet',
        }, COIN))).toBe('Mainnet checkpoint #981,739');
    });

    it('capitalizes every network and omits a missing checkpoint number', () => {
        expect(joined(describeConsensus('ANCHOR', { network: 'regtest' }, COIN)))
            .toBe('Regtest checkpoint');
    });

    it('keeps the archive and undecoded anchor words unchanged', () => {
        expect(joined(describeConsensus('ANCHOR', {
            chunk_index: 1,
            network: 'mainnet',
            total_chunks: 3,
        }, COIN))).toBe('mainnet checkpoint (chunk 2 of 3)');
        expect(joined(describeConsensus('ANCHOR', {
            anchor_version_undecoded: true,
        }, COIN))).toBe('Anchor (version not decoded)');
    });

    it('does not put a hostile chain name in the summary', () => {
        const segments = describeConsensus('ANCHOR', { chain: '<img>', network: 'mainnet' }, COIN);
        expect(segments).toEqual([{ text: 'Mainnet checkpoint' }]);
        expect(JSON.stringify(segments)).not.toContain('<a');
    });
});
