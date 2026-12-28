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
import {
    cleanup, fireEvent, render, screen, within,
} from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { apiClient } from '../../../src/api/client.js';
import { CoinPriceCards } from '../../../src/pages/prices/CoinPriceCards.jsx';
import styles from '../../../src/pages/prices/coinPriceCards.module.css';
import { buildCard, readRound } from '../../../src/pages/prices/priceLanding.js';
import { EXPLORER_ICONS } from '../../../src/style-guide/sections/IconsSection.jsx';
import { TOKEN_VALUES } from '../../../src/style-guide/sections/TokensSection.jsx';
import {
    HISTORY_DAY_EUR,
    HISTORY_DAY_USD,
    HISTORY_HOUR_EUR,
    HISTORY_HOUR_USD,
    ROUND_TDOGE,
} from '../../fixtures/priceLanding.js';

const COINS = [
    ['BTC', 'Bitcoin'],
    ['LTC', 'Litecoin'],
    ['DOGE', 'Dogecoin'],
    ['XCHAIN', 'XChain'],
];

const cardStyles = readFileSync(resolve(
    process.cwd(),
    'web/src/pages/prices/coinPriceCards.module.css',
), 'utf8');

afterEach(cleanup);

function cardsFor(fiat) {
    const usd = fiat === 'USD';
    return COINS.map(([asset, name]) => buildCard({
        asset,
        name,
        fiat,
        round: readRound(ROUND_TDOGE),
        day: usd ? HISTORY_DAY_USD : HISTORY_DAY_EUR,
        hour: usd ? HISTORY_HOUR_USD : HISTORY_HOUR_EUR,
        usdDay: HISTORY_DAY_USD,
        usdHour: HISTORY_HOUR_USD,
    }));
}

describe('CoinPriceCards', () => {
    it('catalogs every card token and retains the merged style-guide entries', () => {
        const tokenNames = TOKEN_VALUES.map(({ name }) => name);
        const catalogTokens = new Set(tokenNames);
        const cardTokens = cardStyles.match(/--xc-[a-z0-9-]+/gu) ?? [];
        const iconNames = EXPLORER_ICONS.map(([name]) => name);
        const catalogIcons = new Set(iconNames);

        expect(catalogTokens.size).toBe(tokenNames.length);
        expect(cardTokens.every((token) => catalogTokens.has(token))).toBe(true);
        expect([
            '--xc-hero-bg',
            '--xc-hero-border',
            '--xc-hero-pill-down-bg',
            '--xc-hero-pill-down-text',
            '--xc-hero-pill-up-bg',
            '--xc-hero-pill-up-text',
            '--xc-hero-text',
            '--xc-hero-text-muted',
        ].every((token) => catalogTokens.has(token))).toBe(true);
        expect(catalogIcons.size).toBe(iconNames.length);
        expect(['Minus', 'TrendingDown', 'TrendingUp', 'Trophy'].every(
            (icon) => catalogIcons.has(icon),
        )).toBe(true);
    });

    it('renders the four USD cards in coin order with metrics and charts', () => {
        render(<CoinPriceCards network="testnet" cards={cardsFor('USD')} error={null} />);

        const cards = screen.getAllByRole('article');
        expect(cards.map((card) => card.getAttribute('aria-label'))).toEqual([
            'BTC/USD price card',
            'LTC/USD price card',
            'DOGE/USD price card',
            'XCHAIN/USD price card',
        ]);

        const btc = within(cards[0]);
        expect(btc.getByText('43,198')).toBeTruthy();
        expect(btc.getByText('USD')).toBeTruthy();
        expect(btc.getByText('-3.30%')).toBeTruthy();
        expect(btc.getByText('24 h')).toBeTruthy();
        expect(btc.getByText('-44.36%')).toBeTruthy();
        expect(btc.getByText('since Aug 28')).toBeTruthy();
        expect(btc.getByText('High').textContent).toBe('High 86,514');
        expect(btc.getByText('Low').textContent).toBe('Low 42,844');
        expect(btc.getByText('last 101 days, daily')).toBeTruthy();

        for (const card of cards) {
            expect(within(card).getByRole('img', {
                name: `${card.getAttribute('aria-label').replace(' price card', '')}, daily, last 101 days`,
            })).toBeTruthy();
        }
    });

    it('applies down and flat pill tones', () => {
        render(<CoinPriceCards network="testnet" cards={cardsFor('USD')} error={null} />);

        expect(screen.getByText('-3.30%').closest('span').classList.contains(styles.down)).toBe(true);
        expect(screen.getByText('-44.36%').closest('span').classList.contains(styles.down)).toBe(true);

        const xchain = within(screen.getByRole('article', { name: 'XCHAIN/USD price card' }));
        for (const change of xchain.getAllByText('0.00%')) {
            expect(change.closest('span').classList.contains(styles.flat)).toBe(true);
        }
    });

    it('shows null changes as no data and falls back to the default token icon', () => {
        const cards = cardsFor('USD');
        cards[0] = { ...cards[0], change24h: null, sinceStart: null };
        render(<CoinPriceCards network="testnet" cards={cards} error={null} />);

        const btc = within(screen.getByRole('article', { name: 'BTC/USD price card' }));
        expect(btc.getAllByText('no data')).toHaveLength(2);

        const xchain = screen.getByRole('article', { name: 'XCHAIN/USD price card' });
        const tokenIcon = xchain.querySelector(`img.${styles.tokenIcon}`);
        fireEvent.error(tokenIcon);
        expect(tokenIcon.getAttribute('src')).toBe(apiClient.url('iconDefault', {}));
    });

    it('renders converted EUR XCHAIN metrics with a quiet source note', () => {
        render(<CoinPriceCards network="testnet" cards={cardsFor('EUR')} error={null} />);

        const xchain = within(screen.getByRole('article', { name: 'XCHAIN/EUR price card' }));
        expect(xchain.getByText('converted from USD')).toBeTruthy();
        expect(xchain.getByRole('img', { name: 'XCHAIN/EUR, daily, last 101 days' })).toBeTruthy();
    });

    it('renders loading and unavailable states', () => {
        const view = render(<CoinPriceCards network="testnet" cards={null} error={null} />);
        expect(screen.getByRole('region', { name: 'Loading page' })).toBeTruthy();

        view.rerender(<CoinPriceCards network="testnet" cards={null} error={new Error('offline')} />);
        expect(screen.getByText('Prices unavailable right now.')).toBeTruthy();
        expect(screen.queryByRole('region', { name: 'Loading page' })).toBeNull();
    });
});
