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
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ActionDetails } from '../../../src/actions/ActionDetails.jsx';
import { actionDetails } from '../../../src/actions/details/index.js';

const COIN = 'TBTC';
const LEGACY_SOURCE = readFileSync(
    resolve(process.cwd(), 'src/content/js/xchain/action_detail.js'),
    'utf8',
);
const SYSTEM_SOURCE = readFileSync(
    resolve(process.cwd(), 'src/content/js/xchain/action_system_summaries.js'),
    'utf8',
);
const MARKER_SOURCE = readFileSync(
    resolve(process.cwd(), 'src/content/js/xchain/action_markers.js'),
    'utf8',
);
const GOLDEN = JSON.parse(readFileSync(
    resolve(process.cwd(), 'test/fixtures/action-detail-golden.json'),
    'utf8',
));
const SYSTEM_FIXTURE_SOURCE = readFileSync(
    resolve(process.cwd(), 'test/unit/db/readers/actions/db_action_summary_batch_parity.test.js'),
    'utf8',
);
const TRANSACTION_FIXTURE = JSON.parse(readFileSync(
    resolve(
        process.cwd(),
        'web/test/fixtures/testnet/TBTC_api_transaction_988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb-79adb3292edb.json',
    ),
    'utf8',
));

const GROUP_ACTIONS = [
    'ADDRESS', 'AIRDROP', 'BROADCAST', 'CALLBACK', 'DIVIDEND',
    'DISPENSER', 'DISPENSE', 'DISPENSER_CLOSE', 'DISPENSER_CANCEL',
    'DISPENSER_EXPIRE', 'DISPENSER_EDIT', 'SWAP', 'SWAP_MATCH', 'SWAP_CANCEL',
    'SWAP_EXPIRE', 'SWAP_EDIT', 'ORDER', 'ORDER_MATCH', 'ORDER_CANCEL',
    'ORDER_EXPIRE', 'ORDER_EDIT', 'FILE', 'ISSUE', 'LINK', 'LIST', 'BET',
    'MESSAGE', 'MINT', 'SEND', 'SWEEP', 'SLEEP',
    'DESTROY', 'STAKE', 'UNSTAKE', 'DELEGATE', 'COLLECT', 'SLASH', 'DEPLOY',
    'EXECUTE', 'DEPOSIT', 'WITHDRAW', 'VOTE',
    'ANCHOR', 'PRICE', 'ATTEST', 'XPOLICY', 'LIST_SHARE',
];

function isNull(value) {
    return value === null || value === undefined || value === '';
}

function escapeHtml(value) {
    if (value === null || value === undefined) return '';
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

function legacyRenderer() {
    const context = {
        XC: {
            coin: COIN,
            dispenser_preferences: { 1: 'Owner only', 2: 'Anyone' },
            list_types: { 1: 'Token', 2: 'Address', 3: 'Union' },
        },
        bcadd: (left, right) => String(Number(left) + Number(right)),
        bcmul: (left, right) => (Number(left) * Number(right)).toFixed(2),
        escapeHtml,
        formatAmount,
        formatCoinLegAmount(pageCoin, legCoin, tick, amount) {
            if (isNull(tick)) {
                const text = [formatAmount(amount), legCoin].filter((value) => !isNull(value));
                return text.join(' ') || '-';
            }
            return `${formatAmount(amount)} <a>${escapeHtml(tick)}</a>`;
        },
        formatLink: (url, text) => `<a href="${escapeHtml(url)}">${escapeHtml(text)}</a>`,
        formatLinkAmount: (url, text, icon, amount) => (
            `${formatAmount(amount)}${isNull(text) ? '' : ` <a href="${escapeHtml(url)}">${escapeHtml(text)}</a>`}`
        ),
        isNull,
        isNumeric: (value) => !Number.isNaN(parseFloat(value)) && Number.isFinite(Number(value)),
        networkCoin: (coin) => coin,
        nullToBlank: (value) => isNull(value) ? '' : value,
        numeral: (value) => ({ format: () => formatAmount(value).split('.')[0] }),
        tokenUrl: (coin, tick) => `/${coin}/token/${encodeURIComponent(String(tick))}`,
    };
    vm.createContext(context);
    vm.runInContext(`${LEGACY_SOURCE}\n${SYSTEM_SOURCE}\n${MARKER_SOURCE}`, context);
    return context.getActionDetails;
}

function balancedFunction(source, name) {
    const start = source.indexOf(`function ${name}(`);
    if (start < 0) throw new Error(`Missing fixture function ${name}`);
    const brace = source.indexOf('{', start);
    let depth = 0;
    for (let index = brace; index < source.length; index += 1) {
        if (source[index] === '{') depth += 1;
        if (source[index] === '}' && --depth === 0) {
            return source.slice(start, index + 1);
        }
    }
    throw new Error(`Incomplete fixture function ${name}`);
}

const fixtureFor = Function(
    `"use strict"; ${balancedFunction(SYSTEM_FIXTURE_SOURCE, 'fixtureFor')}; return fixtureFor;`,
)();
const SYSTEM_ROWS = [4, 5, 6, 7].map(fixtureFor);
const PARITY_ROWS = [
    ...GROUP_ACTIONS.map((action) => ({ action, info: GOLDEN.captures[action].rows.result })),
    ...SYSTEM_ROWS.map((info) => ({ action: info.action, info })),
];
const getLegacyDetails = legacyRenderer();

function htmlText(html) {
    return String(html)
        .replace(/<[^>]*>/g, '')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&');
}

function joined(segments) {
    return segments.map((segment) => {
        if ('text' in segment) return segment.text;
        if ('amount' in segment) {
            const amount = formatAmount(segment.amount);
            const tick = isNull(segment.tick) ? '' : String(segment.tick);
            return amount + (amount && tick ? ' ' : '') + tick;
        }
        if ('address' in segment) return String(segment.address ?? '');
        if ('tx' in segment) return String(segment.tx ?? '');
        if ('action_index' in segment) return String(segment.action_index ?? '');
        if ('badge' in segment) return ` ${segment.badge} `;
        throw new Error(`Unknown segment ${JSON.stringify(segment)}`);
    }).join('');
}

afterEach(cleanup);

describe('actionDetails', () => {
    it.each(PARITY_ROWS)('matches legacy text for $action', ({ action, info }) => {
        expect(joined(actionDetails(action, info, COIN))).toBe(
            htmlText(getLegacyDetails(action, info)),
        );
    });

    it('matches the complete legacy SEND text for a real transaction row', () => {
        const send = TRANSACTION_FIXTURE.body.actions
            .find((item) => item.action === 'SEND').details;
        const segments = actionDetails('SEND', send, COIN);

        expect(joined(segments)).toBe(htmlText(getLegacyDetails('SEND', send)));
    });

    it('renders fixture rows on one line with linked tokens and addresses', () => {
        const send = GOLDEN.captures.SEND.rows.result;
        const sendSegments = actionDetails('SEND', send, COIN);
        const sendView = render(<ActionDetails coin={COIN} segments={sendSegments} />);
        const sendText = '10 TESTTOK to destination-address';

        expect(joined(sendSegments)).toBe(htmlText(getLegacyDetails('SEND', send)));
        expect(sendView.container.firstElementChild.textContent).toBe(sendText);
        expect(sendView.container.firstElementChild.getAttribute('title')).toBe(sendText);
        expect(sendView.getByRole('link', { name: '10 TESTTOK' }).getAttribute('href'))
            .toBe('/TBTC/token/TESTTOK');
        expect(sendView.getByRole('link', { name: 'destination-address' }).getAttribute('href'))
            .toBe('/TBTC/address/destination-address');

        cleanup();
        const sweep = GOLDEN.captures.SWEEP.rows.result;
        const sweepView = render(
            <ActionDetails coin={COIN} segments={actionDetails('SWEEP', sweep, COIN)} />,
        );

        expect(sweepView.getByRole('link', { name: 'source-address' }).getAttribute('href'))
            .toBe('/TBTC/address/source-address');
        expect(sweepView.getByRole('link', { name: 'destination-address' }).getAttribute('href'))
            .toBe('/TBTC/address/destination-address');
    });

    it('keeps the full long fixture detail text in the title', () => {
        const message = 'A long plaintext action detail that remains available after truncation';
        const info = {
            ...GOLDEN.captures.MESSAGE.rows.result,
            action_format: 3,
            plaintext_message: message,
        };
        const view = render(
            <ActionDetails coin={COIN} segments={actionDetails('MESSAGE', info, COIN)} />,
        );
        const line = view.container.firstElementChild;

        expect(line.textContent).toBe(message);
        expect(line.getAttribute('title')).toBe(message);
    });

    it('renders an unknown fixture row with its humanized action name', () => {
        const segments = actionDetails(
            'FUTURE_ACTION',
            GOLDEN.captures.UNKNOWN.rows.result,
            COIN,
        );
        const view = render(<ActionDetails coin={COIN} segments={segments} />);

        expect(segments).toEqual([{ text: 'Future action' }]);
        expect(view.container.firstElementChild.textContent).toBe('Future action');
    });

});
