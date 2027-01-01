// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    mintedText,
    TokenLeaderboards,
} from '../../../src/pages/tokens/TokenLeaderboards.jsx';
import { Sparkline } from '../../../src/parts/landing/Sparkline.jsx';

const fixture = {
    coins: ['TBTC', 'TDOGE', 'TLTC'],
    counts: { TBTC: 33, TDOGE: 59, TLTC: 9 },
    failed: [],
    boards: {
        held: [
            {
                rank: 1,
                coin: 'TBTC',
                tick: 'LMPMX5XU986',
                supply: '832100',
                max_supply: '832100',
                decimals: 0,
                block_index: 164394,
                block_time: 1764555000,
                holders: 17000,
            },
            {
                rank: 2,
                coin: 'TDOGE',
                tick: 'SMALL',
                supply: '100',
                max_supply: '1000',
                decimals: 0,
                block_index: 157001,
                block_time: 1761000000,
                holders: 99,
            },
        ],
        new: [{
            rank: 1,
            coin: 'TBTC',
            tick: 'LMPMX5XU986',
            supply: '832100',
            max_supply: '832100',
            decimals: 0,
            block_index: 164394,
            block_time: 1764555000,
        }],
        trending: [{
            rank: 1,
            coin: 'TBTC',
            tick: 'DOGE.BRPB1201',
            supply: '26',
            max_supply: '0',
            decimals: 0,
            block_index: 164320,
            block_time: 1764550000,
            actions: 4,
            daily: [0, 0, 0, 1, 1, 0, 2],
        }],
        dispensed: [{
            rank: 1,
            coin: 'TDOGE',
            tick: 'MGRTEST',
            supply: '1000',
            max_supply: '1000',
            decimals: 0,
            block_index: 157000,
            block_time: 1761000000,
            dispenses: 3,
        }],
        supply: [{
            rank: 1,
            coin: 'TLTC',
            tick: 'JUNK',
            supply: '98765432',
            max_supply: '98765432',
            decimals: 0,
            block_index: 150000,
            block_time: 1760000000,
        }],
    },
};

function cloneFixture() {
    return structuredClone(fixture);
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-12-05T00:00:00Z'));
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    localStorage.clear();
});

function chainRow(coin, tokens, extra = {}) {
    return {
        coin,
        failed: false,
        tokens,
        held: { tick: `${coin}HELD`, holders: 1200 },
        heldCounting: false,
        newest: { tick: `${coin}NEW`, block_time: 1764555000 },
        newestCounting: false,
        ...extra,
    };
}

const FAILED = {
    failed: true, held: null, newest: null,
};

function openChains(chains) {
    const view = render(<TokenLeaderboards data={{ ...cloneFixture(), chains }} />);
    fireEvent.click(view.getByRole('tab', { name: 'Tokens by chain' }));
    const panel = view.getByRole('tabpanel');
    return {
        view,
        panel,
        heads: within(panel).queryAllByRole('columnheader').map((cell) => cell.textContent),
        cells: within(panel).getAllByRole('row').slice(1).map((row) => (
            within(row).getAllByRole('cell').map((cell) => cell.textContent)
        )),
    };
}

describe('Tokens by chain tab', () => {
    it('shows one row per chain with its count, most held and newest token', () => {
        const { view, panel, heads, cells } = openChains([
            chainRow('TDOGE', 51352), chainRow('TBTC', 33), chainRow('TLTC', 0),
        ]);

        expect(heads).toEqual([
            '#', 'Chain', 'Tokens', 'Most held', 'Holders', 'Newest', 'Registered',
        ]);
        expect(cells).toEqual([
            ['1', 'Dogecoin', '51,352', 'TDOGEHELD1,200 holders', '1,200', 'TDOGENEW', '4 days ago'],
            ['2', 'Bitcoin', '33', 'TBTCHELD1,200 holders', '1,200', 'TBTCNEW', '4 days ago'],
            ['3', 'Litecoin', '0', 'TLTCHELD1,200 holders', '1,200', 'TLTCNEW', '4 days ago'],
        ]);
        expect(within(panel).getByRole('link', { name: 'TDOGEHELD' }).getAttribute('href'))
            .toBe('/TDOGE/token/TDOGEHELD');
        expect(within(panel).getByRole('link', { name: 'TBTCNEW' }).getAttribute('href'))
            .toBe('/TBTC/token/TBTCNEW');
        expect(view.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent))
            .toEqual(['New', 'Trending', 'Most held', 'Most dispensed', 'Largest supply']);
    });

    it('names a missing answer, an unfinished count and a missing holder, never as zero', () => {
        const { cells } = openChains([
            chainRow('TDOGE', 59),
            chainRow('TLTC', 9, { held: null }),
            chainRow('TBTC', null, FAILED),
            chainRow('RBTC', null, { held: null, heldCounting: true }),
        ]);

        expect(cells.slice(1)).toEqual([
            ['2', 'Litecoin', '9', 'None yet', '–', 'TLTCNEW', '4 days ago'],
            ['–', 'Bitcoin', 'Unavailable right now', '–', '–', '–', '–'],
            ['–', 'Bitcoin', 'Still counting', 'Still counting', '–', 'RBTCNEW', '4 days ago'],
        ]);
    });

    it('leaves out token columns that would be empty on every row', () => {
        const noHolders = openChains([chainRow('TLTC', 9, { held: null })]);
        expect(noHolders.heads).toEqual(['#', 'Chain', 'Tokens', 'Newest', 'Registered']);
        expect(within(noHolders.panel).getByText('Number of tokens on this chain.')).toBeTruthy();
        noHolders.view.unmount();

        const allFailed = openChains(['TBTC', 'TDOGE'].map((coin) => chainRow(coin, null, FAILED)));
        expect(allFailed.heads).toEqual(['#', 'Chain', 'Tokens']);
        expect(allFailed.cells.map((row) => row[2]))
            .toEqual(['Unavailable right now', 'Unavailable right now']);
    });

    it('lists eight chains', () => {
        const coins = Array.from({ length: 8 }, (_, index) => `NET${index + 1}`);
        const { cells } = openChains(coins.map((coin, index) => chainRow(coin, 800 - index)));
        expect(cells.map(([rank, , tokens]) => [rank, tokens]))
            .toEqual(coins.map((coin, index) => [String(index + 1), String(800 - index)]));
        coins.forEach((coin, index) => expect(cells[index][1]).toContain(coin));
    });
});

describe('TokenLeaderboards', () => {
    it('renders six tabs in order with the Most held board open', () => {
        const view = render(<TokenLeaderboards data={fixture} />);
        const tabs = view.getAllByRole('tab');

        expect(tabs.map((tab) => tab.textContent)).toEqual([
            'New', 'Trending', 'Most held', 'Most dispensed', 'Largest supply', 'Tokens by chain',
        ]);
        expect(tabs.map((tab) => tab.getAttribute('aria-selected'))).toEqual([
            'false', 'false', 'true', 'false', 'false', 'false',
        ]);
        expect(view.getByRole('heading', { level: 2, name: 'Most held tokens' })).toBeTruthy();
        expect(view.getByText(
            'Ranked by the number of addresses holding a balance today. Bars use a log scale.',
        )).toBeTruthy();
    });

    it('renders the held columns, token details, and logarithmic holder bars', () => {
        const view = render(<TokenLeaderboards data={fixture} />);
        const panel = view.getByRole('tabpanel');

        expect(within(panel).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
            '#', 'Token', 'Chain', 'Holders', 'Supply', 'Minted', 'Registered',
        ]);
        expect(within(panel).getByRole('link', { name: 'LMPMX5XU986' })
            .getAttribute('href')).toBe('/TBTC/token/LMPMX5XU986');
        expect(within(panel).getAllByText('Bitcoin').length).toBeGreaterThan(0);
        expect(within(panel).getByText('17,000')).toBeTruthy();

        const fills = panel.querySelectorAll('[class*="leaderFill"]');
        expect(fills).toHaveLength(2);
        expect(fills[0].getAttribute('style')).toContain('width: 100%');
        expect(parseFloat(fills[1].style.width)).toBeCloseTo(
            Math.log10(100) / Math.log10(17001) * 100,
        );
        expect(fills[0].getAttribute('style')).toContain('rgb(247, 147, 26)');
    });

    it('renders the four preview boards with their exact secondary and value content', () => {
        const view = render(<TokenLeaderboards data={fixture} />);

        expect(view.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent))
            .toEqual(['New', 'Trending', 'Most dispensed', 'Largest supply']);

        const cards = view.getAllByRole('heading', { level: 3 })
            .map((heading) => heading.closest('section'));
        expect(within(cards[0]).getByText('Bitcoin, 4 days ago')).toBeTruthy();
        expect(within(cards[0]).getByText('832,100')).toBeTruthy();
        expect(within(cards[1]).getByText('Bitcoin, 4 actions in 7 days')).toBeTruthy();
        expect(within(cards[1]).getByRole('img', { name: 'Actions per day, last 7 days' }))
            .toBeTruthy();
        expect(within(cards[2]).getByText('Dogecoin')).toBeTruthy();
        expect(within(cards[2]).getByText('3 dispenses')).toBeTruthy();
        expect(within(cards[3]).getByText('Litecoin')).toBeTruthy();
        expect(within(cards[3]).getByText('98,765,432')).toBeTruthy();
    });

    it('uses singular preview labels for one holder, action, and dispense', () => {
        const singular = cloneFixture();
        singular.boards.held[0].holders = 1;
        singular.boards.trending[0].actions = 1;
        singular.boards.dispensed[0].dispenses = 1;
        const view = render(<TokenLeaderboards data={singular} />);

        expect(view.getByText('Bitcoin, 1 action in 7 days')).toBeTruthy();
        expect(view.getByText('1 dispense')).toBeTruthy();
        fireEvent.click(view.getByRole('tab', { name: 'New' }));
        expect(view.getByText('1 holder')).toBeTruthy();
    });

    it('shortens the New definition for one selected coin', () => {
        const oneCoin = cloneFixture();
        oneCoin.coins = ['TBTC'];
        const view = render(<TokenLeaderboards data={oneCoin} />);

        expect(view.getByText('Newest registrations.')).toBeTruthy();
        expect(view.queryByText('Newest registrations, every chain.')).toBeNull();
    });

    it('shows loading and empty states on every board', () => {
        const loading = render(<TokenLeaderboards data={null} />);

        expect(within(loading.getByRole('tabpanel')).getByText('Loading')
            .getAttribute('aria-busy')).toBe('true');
        expect(loading.getAllByText('Loading')).toHaveLength(5);
        loading.unmount();

        const emptyData = cloneFixture();
        Object.keys(emptyData.boards).forEach((id) => { emptyData.boards[id] = []; });
        const empty = render(<TokenLeaderboards data={emptyData} />);

        expect(within(empty.getByRole('tabpanel')).getByText('No tokens yet.')).toBeTruthy();
        expect(empty.getAllByText('No tokens yet.')).toHaveLength(5);
    });
});

describe('mintedText', () => {
    it('formats every maximum and percentage branch', () => {
        expect(mintedText('10', '0')).toBe('No max');
        expect(mintedText('10', '')).toBe('No max');
        expect(mintedText('10', null)).toBe('No max');
        expect(mintedText('10', '10')).toBe('100% of max');
        expect(mintedText('2', '3')).toBe('66% of max');
        expect(mintedText('1', '1000')).toBe('0.10% of max');
        expect(mintedText('1', '10000')).toBe('0.01% of max');
        expect(mintedText('1', '10001')).toBe('under 0.01% of max');
        expect(mintedText('0', '100')).toBe('0% of max');
        expect(mintedText('9007199254740992', '9007199254740993')).toBe('99% of max');
    });
});

describe('Sparkline', () => {
    it('draws flat zero and rising series across the 72 by 24 box', () => {
        const flat = render(<Sparkline points={[0, 0, 0]} color="#123456" label="Flat" />);
        const flatSvg = flat.getByRole('img', { name: 'Flat' });

        expect(flatSvg.getAttribute('width')).toBe('72');
        expect(flatSvg.getAttribute('height')).toBe('24');
        expect(flatSvg.querySelector('polyline').getAttribute('points'))
            .toBe('0,24 36,24 72,24');
        flat.unmount();

        const rising = render(<Sparkline points={[0, 1, 2]} color="#abcdef" label="Rising" />);
        const line = rising.getByRole('img', { name: 'Rising' }).querySelector('polyline');

        expect(line.getAttribute('points')).toBe('0,24 36,12 72,0');
        expect(line.getAttribute('stroke')).toBe('#abcdef');
    });
});
