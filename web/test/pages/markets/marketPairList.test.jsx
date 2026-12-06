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
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MarketPairList } from '../../../src/pages/markets/MarketPairList.jsx';
import styles from '../../../src/pages/markets/marketPairList.module.css';

const stylesheet = readFileSync(
    'web/src/pages/markets/marketPairList.module.css',
    'utf8',
);

afterEach(cleanup);

describe('MarketPairList', () => {
    it('renders pair details, encoded links, figures, notes, and tones', () => {
        render(<MarketPairList rows={[
            {
                key: 'priced-up',
                coin: 'TBTC',
                tick1: 'CARD/RARE',
                tick2: 'BTC',
                sub: 'no open bid or ask',
                value: '0.00002',
                unit: 'btc',
                tone: 'up',
            },
            {
                key: 'priced-down',
                coin: 'TDOGE',
                tick1: 'SWAPTEST',
                tick2: 'DOGE',
                sub: 'one open ask',
                value: '3',
                tone: 'down',
            },
            {
                key: 'untraded',
                coin: 'TLTC',
                tick1: 'PLGTEST',
                tick2: 'LTC',
                sub: 'Litecoin listing #10185',
                note: 'no trade yet',
            },
        ]} emptyText="No markets" />);

        const encoded = screen.getByRole('link', { name: 'CARD/RARE/BTC' });
        expect(encoded.getAttribute('href')).toBe('/TBTC/market/CARD%2FRARE/BTC');
        expect(screen.getByText('no open bid or ask')).toBeTruthy();

        const pricedUp = screen.getByText('0.00002').closest('span');
        expect(within(pricedUp).getByText('btc')).toBeTruthy();
        expect(pricedUp.classList.contains(styles.up)).toBe(true);

        const pricedDown = screen.getByText('3');
        expect(pricedDown.classList.contains(styles.down)).toBe(true);
        expect(screen.getByText('no trade yet')).toBeTruthy();
    });

    it.each([undefined, []])('renders empty text for rows %s', (rows) => {
        render(<MarketPairList rows={rows} emptyText="No markets available" />);

        expect(screen.getByText('No markets available')).toBeTruthy();
        expect(screen.queryByRole('list')).toBeNull();
    });

    it('uses the cataloged danger foreground token for falling values', () => {
        const downRule = stylesheet.match(/\.down\s*\{([^}]*)\}/)?.[1];

        expect(downRule).toContain('color: var(--xc-danger-fg);');
        expect(downRule).not.toContain('color: var(--xc-danger);');
    });
});
