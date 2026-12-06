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
import { BlocksStatBand } from '../../../src/pages/blocks/BlocksStatBand.jsx';
import { loadBlocksLanding } from '../../../src/pages/blocks/blocksLandingData.js';
import tileStyles from '../../../src/parts/landing/chainStatTile.module.css';
import {
    blockListBody,
    blockStatsBody,
    statusBody,
} from '../../fixtures/blocksLanding.js';

const COINS = ['TBTC', 'TLTC', 'TDOGE'];
const AVERAGES = Object.freeze({ TBTC: 588, TLTC: 46, TDOGE: 33 });
const STATUS = statusBody({
    TBTC: { state: 'live', decoderLag: 0, chainLag: 0, halted: false },
    TLTC: { state: 'live', decoderLag: 0, chainLag: 0, halted: false },
    TDOGE: { state: 'behind', decoderLag: 3, chainLag: 0, halted: false },
});

function buildData(coins = COINS) {
    return loadBlocksLanding({
        coins,
        readBlocks: (coin) => blockListBody(coin),
        readStats: (coin) => blockStatsBody(coin, { avg: AVERAGES[coin] }),
        readStatus: () => STATUS,
    });
}

afterEach(cleanup);

describe('BlocksStatBand', () => {
    it('renders the four mockup tiles and windows in order', async () => {
        const view = render(<BlocksStatBand data={await buildData()} coins={COINS} />);
        const band = view.getByRole('region', { name: 'Block statistics' });

        expect([...band.children].map((tile) => (
            within(tile).getByText(/^(Chain tip|Blocks indexed|Sync|Average block time)$/).textContent
        ))).toEqual(['Chain tip', 'Blocks indexed', 'Sync', 'Average block time']);
        expect([...band.querySelectorAll(`.${tileStyles.window}`)].map((window) => (
            window.textContent
        ))).toEqual(['right now', 'all time', 'right now', 'last 100 blocks']);
        expect(within(band.children[0]).getByText('165,028')).toBeTruthy();
        expect(within(band.children[0]).getByText('5,109,345')).toBeTruthy();
        expect(within(band.children[0]).getByText('68,139,685')).toBeTruthy();
        expect(within(band.children[1]).getByText('15,329')).toBeTruthy();
        expect(within(band.children[1]).getByText('246,846')).toBeTruthy();
        expect(within(band.children[1]).getByText('292,186')).toBeTruthy();
        expect(view.queryByText(/needs new endpoint/i)).toBeNull();
    });

    it('shows the aggregate only on the multi-chain network view', async () => {
        const network = render(<BlocksStatBand data={await buildData()} coins={COINS} />);
        expect(network.getByText('554,361')).toBeTruthy();
        network.unmount();

        const coins = ['TBTC'];
        const chain = render(<BlocksStatBand data={await buildData(coins)} coins={coins} />);
        expect(chain.queryByText('554,361')).toBeNull();
        expect(chain.getAllByRole('listitem')).toHaveLength(4);
        expect(chain.getAllByText('Bitcoin')).toHaveLength(4);
        expect(chain.queryByText('Litecoin')).toBeNull();
        expect(chain.queryByText('Dogecoin')).toBeNull();
    });

    it('renders sync tones and formatted average block times', async () => {
        const view = render(<BlocksStatBand data={await buildData()} coins={COINS} />);
        const synced = view.getAllByText('in sync');
        const behind = view.getByText('3 behind');

        expect(synced).toHaveLength(2);
        expect(synced.every((value) => value.classList.contains(tileStyles.success))).toBe(true);
        expect(behind.classList.contains(tileStyles.warning)).toBe(true);
        expect(view.getByText('9.8 min')).toBeTruthy();
        expect(view.getByText('46 s')).toBeTruthy();
        expect(view.getByText('33 s')).toBeTruthy();
    });

    it('shows four loading states without chain lines or annotations', () => {
        const view = render(<BlocksStatBand data={null} coins={COINS} />);

        expect(view.getAllByText('Loading')).toHaveLength(4);
        expect(view.queryAllByRole('listitem')).toHaveLength(0);
        expect(view.queryByText('554,361')).toBeNull();
        expect(view.queryByText(/needs new endpoint/i)).toBeNull();
    });
});
