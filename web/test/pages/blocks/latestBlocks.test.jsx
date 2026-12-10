// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { LatestBlocks } from '../../../src/pages/blocks/LatestBlocks.jsx';
import { loadBlocksLanding } from '../../../src/pages/blocks/blocksLandingData.js';
import partStyles from '../../../src/parts/parts.module.css';
import {
    blockListBody,
    blockStatsBody,
    statusBody,
} from '../../fixtures/blocksLanding.js';

const COINS = ['TBTC', 'TDOGE', 'TLTC'];
const NOTE = 'Gap is the time since the block before it. Testnet block times can run ahead of the clock and out of order, so a gap can be negative.';

async function fixtureData(coins = COINS) {
    const gaps = {
        TBTC: [1200, 1200, 1200, 1200, 1200, 1200],
        TLTC: [-300, 300, -300, 300, 300, -600],
        TDOGE: [210, -96, 63, 12, 15, 1],
    };
    const status = statusBody({
        TBTC: { state: 'live', decoderLag: 0, chainLag: 0, halted: false },
        TLTC: { state: 'live', decoderLag: 0, chainLag: 0, halted: false },
        TDOGE: { state: 'behind', decoderLag: 3, chainLag: 0, halted: false },
    });

    return loadBlocksLanding({
        coins,
        readBlocks: (coin) => blockListBody(coin, {
            rows: 7,
            gaps: gaps[coin],
            actions: (index) => (index === 1 ? { sends: 2 } : {}),
        }),
        readStats: (coin) => blockStatsBody(coin),
        readStatus: () => status,
    });
}

afterEach(cleanup);

describe('LatestBlocks', () => {
    it('matches the selected card content, chain order, tiles, links, and note', async () => {
        const view = render(<LatestBlocks data={await fixtureData()} coins={COINS} />);

        expect(view.getByRole('heading', { level: 3, name: 'Latest blocks' })).toBeTruthy();
        expect(view.getByText('newest 6 per chain')).toBeTruthy();
        const columns = view.getAllByRole('region', { name: /latest blocks$/i });
        expect(columns.map((column) => column.getAttribute('aria-label'))).toEqual([
            'Bitcoin latest blocks',
            'Litecoin latest blocks',
            'Dogecoin latest blocks',
        ]);
        expect(columns.map((column) => within(column).getAllByRole('link').length))
            .toEqual([6, 6, 6]);
        expect(within(columns[0]).getAllByRole('link')[0].getAttribute('href'))
            .toBe('/TBTC/block/165028');
        expect(within(columns[0]).getAllByText('+20 min')).toHaveLength(6);
        expect(within(columns[1]).getAllByText('minus 5 min')).toHaveLength(2);
        expect(view.getAllByText('empty').length).toBeGreaterThan(0);
        expect(view.getAllByText('2 actions')).toHaveLength(3);
        const note = view.getByText(NOTE);
        const grid = columns[0].parentElement;
        expect(grid.nextElementSibling).toBe(note);
        expect(view.queryByText(/needs new endpoint/i)).toBeNull();
    });

    it('renders sync pills with the matching tone classes and icons', async () => {
        const view = render(<LatestBlocks data={await fixtureData()} coins={COINS} />);
        const success = view.getAllByText('In sync, waiting for next block');
        const warning = view.getByText('Catching up, 3 blocks behind');

        expect(success).toHaveLength(2);
        expect(success.every((text) => text.parentElement.classList.contains(partStyles.success)))
            .toBe(true);
        expect(warning.parentElement.classList.contains(partStyles.warning)).toBe(true);
        expect(success.every((text) => text.parentElement.querySelector('svg') !== null)).toBe(true);
        expect(warning.parentElement.querySelector('svg')).toBeTruthy();
    });

    it('renders only the selected chain on a chain view', async () => {
        const view = render(<LatestBlocks data={await fixtureData(['TLTC'])} coins={['TLTC']} />);

        expect(view.getAllByRole('region', { name: /latest blocks$/i })).toHaveLength(1);
        expect(view.getByRole('region', { name: 'Litecoin latest blocks' })).toBeTruthy();
        expect(view.queryByText('Bitcoin')).toBeNull();
        expect(view.queryByText('Dogecoin')).toBeNull();
    });

    it('renders unavailable, empty, and unknown-sync states', async () => {
        const data = await fixtureData();
        data.chains[0] = { ...data.chains[0], blocksFailed: true, latest: [] };
        data.chains[1] = { ...data.chains[1], latest: [] };
        data.chains[2] = {
            ...data.chains[2],
            sync: { pill: 'Status unknown', tone: null },
        };
        const view = render(<LatestBlocks data={data} coins={COINS} />);

        expect(view.getByText('Blocks unavailable')).toBeTruthy();
        expect(view.getByText('No blocks indexed yet')).toBeTruthy();
        expect(view.getByText('Status unknown').parentElement.querySelector('svg')).toBeNull();
    });

    it('uses coin order and a busy state while loading', () => {
        const view = render(<LatestBlocks data={null} coins={COINS} />);
        const columns = view.getAllByRole('region', { name: /latest blocks$/i });
        const loading = view.getAllByText('Loading');

        expect(columns.map((column) => column.getAttribute('aria-label'))).toEqual([
            'Bitcoin latest blocks',
            'Dogecoin latest blocks',
            'Litecoin latest blocks',
        ]);
        expect(loading).toHaveLength(3);
        expect(loading.every((state) => state.getAttribute('aria-busy') === 'true')).toBe(true);
    });
});
