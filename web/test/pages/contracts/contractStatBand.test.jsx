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
import { cleanup, render, within } from '@testing-library/react';
import {
    afterEach, beforeEach, describe, expect, it, vi,
} from 'vitest';

import { ContractStatBand } from '../../../src/pages/contracts/ContractStatBand.jsx';
import { loadContractStats } from '../../../src/pages/contracts/loadContractStats.js';
import { EXPLORER_ICONS } from '../../../src/style-guide/sections/IconsSection.jsx';
import { contractStatsBody } from '../../fixtures/contractStats.js';

const COINS = ['TBTC', 'TLTC', 'TDOGE'];
const TIP_TIME = 1764900000;
const stylesheet = readFileSync(
    'web/src/pages/contracts/contractStatBand.module.css',
    'utf8',
);

async function buildData({ coin = null, failed = [], change = null } = {}) {
    const bodies = new Map(COINS.map((bodyCoin) => [bodyCoin, contractStatsBody(bodyCoin)]));
    change?.(bodies);
    return loadContractStats({
        network: 'testnet',
        coin,
        readStats: vi.fn((readCoin) => {
            if (failed.includes(readCoin)) throw new Error('unavailable');
            return bodies.get(readCoin);
        }),
    });
}

function cards(view) {
    return [...view.getByRole('region', { name: 'Contract statistics' }).children];
}

function valueOf(card) {
    return card.children[1].textContent;
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(TIP_TIME * 1000));
    window.localStorage.clear();
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe('ContractStatBand', () => {
    it('renders the TDOGE chain figures, split, status bar, and windows', async () => {
        const view = render(<ContractStatBand data={await buildData({ coin: 'TDOGE' })} />);
        const renderedCards = cards(view);

        expect(renderedCards.map((card) => card.children[0].textContent)).toEqual([
            'Contracts deployed',
            'Valid deployments',
            'Builders',
            'Deployed recently',
        ]);
        expect(renderedCards.map((card) => card.children[0].querySelector('svg').getAttribute(
            'width',
        ))).toEqual(['14', '14', '14', '14']);

        expect(valueOf(renderedCards[0])).toBe('20');
        expect(within(renderedCards[0]).getByText('41 across testnet')).toBeTruthy();
        const split = within(renderedCards[0]).getByRole('group', {
            name: 'Contracts deployed by chain',
        });
        expect([...split.children].map((item) => item.textContent)).toEqual(['18', '3', '20']);

        expect(valueOf(renderedCards[1])).toBe('14 of 20, 70%');
        expect(within(renderedCards[1]).getByText(
            '6 invalid: insufficient fee (native coin output required)',
        )).toBeTruthy();
        expect(within(renderedCards[1]).getByRole('img', {
            name: '14 valid, 6 not valid',
        })).toBeTruthy();

        expect(valueOf(renderedCards[2])).toBe('3 deployers');
        expect(within(renderedCards[2]).getByText('13 distinct code hashes')).toBeTruthy();
        expect(valueOf(renderedCards[3])).toBe('1 in 30 days');
        expect(within(renderedCards[3]).getByText(
            '0 in the last 7 days; newest 17 days ago',
        )).toBeTruthy();
        expect(view.getAllByText(/^(all time|last 30 days)$/).map((pill) => pill.textContent))
            .toEqual(['all time', 'all time', 'all time', 'last 30 days']);
    });

    it('renders merged network figures without a redundant across line', async () => {
        const view = render(<ContractStatBand data={await buildData()} />);
        const renderedCards = cards(view);

        expect(valueOf(renderedCards[0])).toBe('41');
        expect(within(renderedCards[0]).queryByText(/across/)).toBeNull();
        expect(valueOf(renderedCards[1])).toBe('31 of 41, 76%');
        expect(within(renderedCards[1]).getByText(
            '6 invalid: insufficient fee (native coin output required); '
            + '1 invalid: CODE_HASH (no chunks); 3 more',
        )).toBeTruthy();
        expect(valueOf(renderedCards[2])).toBe('10 deployers');
        expect(within(renderedCards[2]).getByText(
            '30 distinct code hashes, counted per chain',
        )).toBeTruthy();
        expect(valueOf(renderedCards[3])).toBe('2 in 30 days');
        expect(within(renderedCards[3]).getByText(
            '0 in the last 7 days; newest 10 days ago',
        )).toBeTruthy();
    });

    it('hides the network total when one chain failed', async () => {
        const data = await buildData({ coin: 'TDOGE', failed: ['TLTC'] });
        const view = render(<ContractStatBand data={data} />);

        expect(within(cards(view)[0]).queryByText(/across/)).toBeNull();
    });

    it('uses singular builder and code hash wording and recognizes all valid', async () => {
        const data = await buildData({
            coin: 'TDOGE',
            change: (bodies) => {
                const body = bodies.get('TDOGE');
                body.contracts_total = 1;
                body.valid_total = 1;
                body.by_status = [{ status: 'valid', count: 1 }];
                body.deployers = 1;
                body.code_hashes = 1;
            },
        });
        const view = render(<ContractStatBand data={data} />);
        const renderedCards = cards(view);

        expect(valueOf(renderedCards[1])).toBe('1 of 1, 100%');
        expect(within(renderedCards[1]).getByText('Every deployment is valid')).toBeTruthy();
        expect(valueOf(renderedCards[2])).toBe('1 deployer');
        expect(within(renderedCards[2]).getByText('1 distinct code hash')).toBeTruthy();
    });

    it('handles an empty contracts view without a percentage or newest time', async () => {
        const data = await buildData({
            coin: 'TDOGE',
            change: (bodies) => {
                const body = bodies.get('TDOGE');
                body.contracts_total = 0;
                body.valid_total = 0;
                body.by_status = [];
                body.deploys = { d7: 0, d30: 0, newest_time: null };
            },
        });
        const view = render(<ContractStatBand data={data} />);
        const renderedCards = cards(view);

        expect(valueOf(renderedCards[1])).toBe('0');
        expect(within(renderedCards[1]).getByText('No deployments yet')).toBeTruthy();
        expect(within(renderedCards[1]).getByRole('img', {
            name: '0 valid, 0 not valid',
        })).toBeTruthy();
        expect(valueOf(renderedCards[3])).toBe('0 in 30 days');
        expect(within(renderedCards[3]).getByText('No deployments yet')).toBeTruthy();
    });

    it.each([
        ['missing data', null],
        ['missing view', { view: null }],
    ])('renders nothing for %s', (_case, data) => {
        const view = render(<ContractStatBand data={data} />);

        expect(view.container.firstChild).toBeNull();
    });

    it('uses the four-to-two column layout and only catalogued color tokens', () => {
        const iconNames = EXPLORER_ICONS.map(([name]) => name);

        expect(iconNames).toEqual(expect.arrayContaining(['CircleCheck', 'FileCode2']));
        expect(stylesheet).toContain('grid-template-columns: repeat(4, minmax(0, 1fr));');
        expect(stylesheet).toContain('@media (max-width: 900px)');
        expect(stylesheet).toContain('grid-template-columns: repeat(2, minmax(0, 1fr));');
        expect(stylesheet).toContain('gap: var(--xc-space-2);');
        expect(stylesheet).not.toMatch(/#[\da-f]{3,8}|rgba?\(|hsla?\(/i);
    });
});
