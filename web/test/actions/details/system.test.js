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
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { int } from '../../../src/parts/format.js';
import { describeSystem } from '../../../src/actions/details/system.js';

const require = createRequire(import.meta.url);
const proxyquire = require('proxyquire');
const Utility = require('../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../test/fixtures/mock-config.js');
const configInfo = createConfigInfoStub();
const Database = proxyquire('../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../src/db/connection.js', {
        mariadb: { createPool: () => ({}) },
    }),
});
const projectionDb = new Database({ configInfo, util: new Utility(configInfo) });

const SYSTEM_SOURCE = readFileSync(
    resolve(process.cwd(), 'src/content/js/xchain/action_system_summaries.js'),
    'utf8',
);
const MARKER_SOURCE = readFileSync(
    resolve(process.cwd(), 'src/content/js/xchain/action_markers.js'),
    'utf8',
);
const ACTION_MANIFEST = JSON.parse(readFileSync(
    resolve(process.cwd(), 'test/fixtures/action-manifest.json'),
    'utf8',
));
const SYSTEM_FIXTURE_SOURCE = readFileSync(
    // fixtureFor lives in the parity suite's support module since its split.
    resolve(process.cwd(), 'test/unit/db/readers/actions/db_action_summary_batch_parity.test/support/fixture.js'),
    'utf8',
);
const MARKER_FIXTURE_SOURCE = readFileSync(
    resolve(process.cwd(), 'test/unit/action_detail/db_action_summary_markers.test.js'),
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
        if ('address' in segment) return String(segment.address);
        if ('block' in segment) return int(segment.block);
        if ('badge' in segment) return ` ${segment.badge} `;
        return '';
    }).join('');
}

function balancedBlock(source, start, open, close) {
    let depth = 0;
    let quote = null;
    let escaped = false;
    for (let index = start; index < source.length; index += 1) {
        const character = source[index];
        if (quote) {
            if (escaped) escaped = false;
            else if (character === '\\') escaped = true;
            else if (character === quote) quote = null;
            continue;
        }
        if (character === '\'' || character === '"' || character === '`') {
            quote = character;
            continue;
        }
        if (character === open) depth += 1;
        if (character === close && --depth === 0) return source.slice(start, index + 1);
    }
    throw new Error(`Unclosed fixture block after offset ${start}`);
}

function fixtureFunction(source, name) {
    const start = source.indexOf(`function ${name}(`);
    if (start < 0) throw new Error(`Missing fixture function ${name}`);
    const bodyStart = source.indexOf('{', start);
    const declaration = source.slice(start, bodyStart)
        + balancedBlock(source, bodyStart, '{', '}');
    return Function(`"use strict"; ${declaration}; return ${name};`)();
}

function fixtureCase(source, title) {
    const start = source.indexOf(`it('${title}'`);
    if (start < 0) throw new Error(`Missing fixture case ${title}`);
    const end = source.indexOf('\n    it(', start + 1);
    return source.slice(start, end < 0 ? source.length : end);
}

function fixtureObject(source, marker) {
    const markerStart = source.indexOf(marker);
    if (markerStart < 0) throw new Error(`Missing fixture marker ${marker}`);
    const start = source.indexOf('{', markerStart);
    const literal = balancedBlock(source, start, '{', '}');
    return Function(`"use strict"; return (${literal});`)();
}

const summaryFixtureFor = fixtureFunction(SYSTEM_FIXTURE_SOURCE, 'fixtureFor');
const SYSTEM_ROWS = [4, 5, 6, 7].map((actionIndex) => {
    const info = summaryFixtureFor(actionIndex);
    return [info.action, info];
});

function projectedMarkerRow(title) {
    const source = fixtureCase(MARKER_FIXTURE_SOURCE, title);
    const actionRow = fixtureObject(source, 'projectActionSummary(');
    return [actionRow.action, projectionDb.projectActionSummary(actionRow).details];
}

const parentCase = fixtureCase(
    MARKER_FIXTURE_SOURCE,
    'a history row with a derived BATCH parent carries it inside details',
);
const parentRow = fixtureObject(parentCase, '[{ action_index: 42');
const MARKER_ROWS = [
    projectedMarkerRow('a multi-send carries leg_count beside its leg-0 fields'),
    projectedMarkerRow('a multi-destroy carries the declared total, including an invalid leg'),
    projectedMarkerRow('a multi-leg airdrop carries leg_count from airdrops[]'),
    projectedMarkerRow('a BATCH parent carries member_count even though it projects no other field'),
    [parentRow.action, parentRow],
];

describe('describeSystem legacy parity', () => {
    it('loads every handled action from tracked fixtures and the conformance manifest', () => {
        expect(SYSTEM_ROWS.map(([action]) => action)).toEqual([
            'BET_EXPIRE', 'ROLLCALL', 'XBRIDGE', 'COINPAY_EXPIRE',
        ]);
        for (const [action] of [...SYSTEM_ROWS, ...MARKER_ROWS]) {
            expect(ACTION_MANIFEST.actions[action]?.explorerRender).toBe(true);
        }
    });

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
            { text: ' ' },
            { address: 'addrD', coin: 'TDOGE' },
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
