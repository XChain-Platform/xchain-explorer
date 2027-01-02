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
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ActionDetails } from '../../../src/actions/ActionDetails.jsx';
import { actionDetails } from '../../../src/actions/details/index.js';
import { fakeAddress } from '../../helpers/fakeAddress.js';

const COIN = 'TBTC';
const LEGACY_SOURCE = readFileSync(
    resolve(process.cwd(), 'src/content/js/xchain/action_detail.js'),
    'utf8',
);
const GOLDEN = JSON.parse(readFileSync(
    resolve(process.cwd(), 'test/fixtures/action-detail-golden.json'),
    'utf8',
));
let clientWidthDescriptor;
let scrollWidthDescriptor;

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
    vm.runInContext(LEGACY_SOURCE, context);
    return context.getActionDetails;
}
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

beforeEach(() => {
    clientWidthDescriptor = Object.getOwnPropertyDescriptor(
        HTMLElement.prototype,
        'clientWidth',
    );
    scrollWidthDescriptor = Object.getOwnPropertyDescriptor(
        HTMLElement.prototype,
        'scrollWidth',
    );
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
        configurable: true,
        get: () => 1000,
    });
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
        configurable: true,
        get: () => 100,
    });
});

afterEach(() => {
    cleanup();
    if (clientWidthDescriptor) {
        Object.defineProperty(HTMLElement.prototype, 'clientWidth', clientWidthDescriptor);
    } else {
        delete HTMLElement.prototype.clientWidth;
    }
    if (scrollWidthDescriptor) {
        Object.defineProperty(HTMLElement.prototype, 'scrollWidth', scrollWidthDescriptor);
    } else {
        delete HTMLElement.prototype.scrollWidth;
    }
});

describe('actionDetails', () => {
    it('matches legacy SEND text through the entry point and renderer', () => {
        const send = GOLDEN.captures.SEND.rows.result;
        const segments = actionDetails('SEND', send, COIN);
        const view = render(<ActionDetails coin={COIN} segments={segments} />);

        expect(joined(segments)).toBe(htmlText(getLegacyDetails('SEND', send)));
        expect(view.container.firstElementChild.textContent)
            .toBe('10 TESTTOK to destination-address');
    });

    it('renders a SEND fixture with linked token and addresses', () => {
        const source = fakeAddress('source');
        const destination = fakeAddress('destination');
        const send = { ...GOLDEN.captures.SEND.rows.result.sends[0], source, destination };
        const segments = actionDetails('SEND', send, COIN);
        const view = render(<ActionDetails coin={COIN} segments={segments} />);
        const sendText = `${source} sent 10 TESTTOK to ${destination}`;

        expect(view.container.firstElementChild.textContent).toBe(sendText);
        expect(view.container.firstElementChild.getAttribute('title')).toBe(sendText);
        const tokenLink = view.getByRole('link', { name: 'TESTTOK' });
        const amount = tokenLink.previousSibling;
        expect(tokenLink.getAttribute('href')).toBe('/TBTC/token/TESTTOK');
        expect(tokenLink.textContent).toBe('TESTTOK');
        expect(amount.textContent).toBe('10 ');
        expect(amount.parentElement.closest('a')).toBeNull();
        expect(view.getByRole('link', { name: source }).getAttribute('href'))
            .toBe(`/TBTC/address/${source}`);
        expect(view.getByRole('link', { name: destination }).getAttribute('href'))
            .toBe(`/TBTC/address/${destination}`);
    });

    it('links a contract id address segment to its contract page', () => {
        const view = render(
            <ActionDetails coin={COIN} segments={[{ address: 'C:BTC:563' }]} />,
        );

        expect(view.getByRole('link', { name: 'C:BTC:563' }).getAttribute('href'))
            .toBe('/TBTC/contract/563');
    });

    it('keeps the full long fixture detail text in the title', () => {
        const send = GOLDEN.captures.SEND.rows.result.sends[0];
        const segments = actionDetails('SEND', send, COIN);
        const view = render(
            <ActionDetails coin={COIN} segments={segments} />,
        );
        const line = view.container.firstElementChild;
        const fullText = line.textContent;

        expect(fullText.length).toBeGreaterThan(50);
        expect(line.textContent).toBe(fullText);
        expect(line.getAttribute('title')).toBe(fullText);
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
