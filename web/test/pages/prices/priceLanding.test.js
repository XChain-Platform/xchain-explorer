// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it, vi } from 'vitest';

import {
    FIAT_ORDER,
    buildCard,
    changeOf,
    loadPriceLanding,
    priceText,
    readRound,
} from '../../../src/pages/prices/priceLanding.js';
import {
    HISTORY_DAY_EUR,
    HISTORY_DAY_USD,
    HISTORY_HOUR_EUR,
    HISTORY_HOUR_USD,
    NOW,
    PRICE_STATS,
    PRICE_STATS_NO_ORACLE,
    ROUND_TDOGE,
} from '../../fixtures/priceLanding.js';

function historyBody(interval, fiat) {
    if (fiat === 'EUR') return interval === 'day' ? HISTORY_DAY_EUR : HISTORY_HOUR_EUR;
    return interval === 'day' ? HISTORY_DAY_USD : HISTORY_HOUR_USD;
}

function fixtureClient({ failHistory = 0, stats = PRICE_STATS } = {}) {
    let historiesToFail = failHistory;
    return {
        read: vi.fn((name, params, options) => {
            if (name === 'priceSnapshots') return Promise.resolve(ROUND_TDOGE);
            if (name === 'priceStats') return Promise.resolve(stats[params.COIN]);
            if (name === 'priceHistory') {
                if (historiesToFail > 0) {
                    historiesToFail -= 1;
                    return Promise.reject(new Error('history unavailable'));
                }
                return Promise.resolve(historyBody(options.query.interval, options.query.fiat));
            }
            return Promise.reject(new Error(`Unexpected read: ${name}`));
        }),
    };
}

function callsFor(client, name) {
    return client.read.mock.calls.filter(([calledName]) => calledName === name);
}

describe('price landing rules', () => {
    it('formats prices at the requested thresholds and precision', () => {
        expect(priceText('43198.00000000')).toBe('43,198');
        expect(priceText('86514.44')).toBe('86,514');
        expect(priceText('32.55000000')).toBe('32.55');
        expect(priceText('0.04473100')).toBe('0.044731');
        expect(priceText('0.79968000')).toBe('0.79968');
        expect(priceText('0.10064')).toBe('0.10064');
        expect(priceText(0)).toBe('0');
    });

    it('calculates signed changes and handles zero or missing bases', () => {
        expect(changeOf(105, 100)).toEqual({ pct: 5, text: '+5.00%', direction: 'up' });
        expect(changeOf(95, 100)).toEqual({ pct: -5, text: '-5.00%', direction: 'down' });
        expect(changeOf(100, 100)).toEqual({ pct: 0, text: '0.00%', direction: 'flat' });
        expect(changeOf(99.999, 100)).toMatchObject({ text: '0.00%', direction: 'flat' });
        expect(changeOf(100, 0)).toBeNull();
        expect(changeOf(null, 100)).toBeNull();
    });

    it('keeps the newest finalized pair values and orders all twelve fiats', () => {
        const round = readRound(ROUND_TDOGE);

        expect(round.round).toBe(14404);
        expect(round.time).toBe(1796517520);
        expect(round.validators).toBe(3);
        expect(round.fiats).toEqual(FIAT_ORDER);
        expect(round.prices['BTC/USD']).toBe('43198.00000000');
        expect(readRound({ data: [{ ...ROUND_TDOGE.data[0], status: 'pending' }] })).toBeNull();
    });

    it('builds all USD card metrics from the round and oracle histories', () => {
        const round = readRound(ROUND_TDOGE);
        const cards = [
            ['BTC', 'Bitcoin'],
            ['LTC', 'Litecoin'],
            ['DOGE', 'Dogecoin'],
            ['XCHAIN', 'XChain'],
        ].map(([asset, name]) => buildCard({
            asset,
            name,
            fiat: 'USD',
            round,
            day: HISTORY_DAY_USD,
            hour: HISTORY_HOUR_USD,
        }));

        expect(cards[0]).toMatchObject({
            priceLabel: '43,198',
            change24h: { text: '-3.30%', direction: 'down' },
            sinceStart: { text: '-44.36%', direction: 'down' },
            sinceLabel: 'since Aug 28',
            high: '86,514',
            low: '42,844',
            tone: 'down',
            missingText: null,
        });
        expect(cards[0].points).toHaveLength(101);
        expect(cards[1]).toMatchObject({
            priceLabel: '32.55',
            change24h: { text: '-3.38%', direction: 'down' },
            sinceStart: { text: '-33.95%', direction: 'down' },
        });
        expect(cards[2]).toMatchObject({
            priceLabel: '0.044731',
            change24h: { text: '-2.76%', direction: 'down' },
            sinceStart: { text: '-47.43%', direction: 'down' },
            high: '0.10064',
            low: '0.04438',
        });
        expect(cards[3]).toMatchObject({
            priceLabel: '0.79968',
            change24h: { text: '0.00%', direction: 'flat' },
            sinceStart: { text: '0.00%', direction: 'flat' },
            tone: 'flat',
        });
    });

    it('explains that XCHAIN is USD-only when the selected fiat is missing', () => {
        const card = buildCard({
            asset: 'XCHAIN',
            name: 'XChain',
            fiat: 'EUR',
            round: readRound(ROUND_TDOGE),
            day: HISTORY_DAY_EUR,
            hour: HISTORY_HOUR_EUR,
        });

        expect(card.price).toBeNull();
        expect(card.missingText).toBe('The oracle publishes XCHAIN in USD only.');
    });
});

describe('loadPriceLanding', () => {
    it('reads all network stats and one TDOGE oracle snapshot on a chain view', async () => {
        const client = fixtureClient();
        const result = await loadPriceLanding({
            client,
            network: 'testnet',
            coin: 'TDOGE',
            coins: ['TDOGE'],
            now: NOW,
        });

        expect(result.oracleCoin).toBe('TDOGE');
        expect(result.stats.map(({ coin }) => coin)).toEqual(['TBTC', 'TDOGE', 'TLTC']);
        expect(result.stats.every(({ body, error }) => body && error === null)).toBe(true);
        expect(result.feeds).toEqual({ coin: 'TDOGE', body: PRICE_STATS.TDOGE });
        expect(callsFor(client, 'priceSnapshots')).toEqual([
            ['priceSnapshots', { COIN: 'TDOGE' }, { query: { limit: 100 } }],
        ]);
        expect(callsFor(client, 'priceStats').map(([, params]) => params.COIN)).toEqual([
            'TBTC', 'TDOGE', 'TLTC',
        ]);
    });

    it('uses the first selected coin for shared oracle reads on a network view', async () => {
        const client = fixtureClient();
        const result = await loadPriceLanding({
            client,
            network: 'testnet',
            coin: null,
            coins: ['TLTC', 'TDOGE'],
            now: NOW,
        });

        expect(result.oracleCoin).toBe('TLTC');
        expect(result.stats.map(({ coin }) => coin)).toEqual(['TLTC', 'TDOGE']);
        expect(callsFor(client, 'priceSnapshots')[0][1]).toEqual({ COIN: 'TLTC' });
    });

    it('loads two histories with exact queries and memoizes a successful fiat', async () => {
        const client = fixtureClient();
        const result = await loadPriceLanding({
            client,
            network: 'testnet',
            coin: 'TDOGE',
            coins: ['TDOGE'],
            now: NOW,
        });

        const first = await result.loadFiat('USD');
        const second = await result.loadFiat('USD');
        const historyCalls = callsFor(client, 'priceHistory');

        expect(first.cards).toHaveLength(4);
        expect(second).toBe(first);
        expect(historyCalls).toHaveLength(2);
        expect(historyCalls.map(([, params]) => params)).toEqual([
            { COIN: 'TDOGE' },
            { COIN: 'TDOGE' },
        ]);
        expect(historyCalls.map(([, , options]) => options.query)).toEqual([
            {
                assets: 'BTC,LTC,DOGE,XCHAIN',
                interval: 'day',
                fiat: 'USD',
                quote: 'USD',
                from: (Math.floor(NOW / 86400) - 100) * 86400,
            },
            {
                assets: 'BTC,LTC,DOGE,XCHAIN',
                interval: 'hour',
                fiat: 'USD',
                quote: 'USD',
                from: NOW - 90000,
            },
        ]);
    });

    it('does not memoize a failed fiat load', async () => {
        const client = fixtureClient({ failHistory: 1 });
        const result = await loadPriceLanding({
            client,
            network: 'testnet',
            coin: 'TDOGE',
            coins: ['TDOGE'],
            now: NOW,
        });

        const failed = await result.loadFiat('USD');
        const recovered = await result.loadFiat('USD');

        expect(failed.cards).toBeNull();
        expect(failed.error).toBeInstanceOf(Error);
        expect(recovered.cards).toHaveLength(4);
        expect(callsFor(client, 'priceHistory')).toHaveLength(4);
    });

    it('falls back to the first available oracle stats body for feeds', async () => {
        const client = fixtureClient({
            stats: {
                ...PRICE_STATS,
                TLTC: undefined,
                TDOGE: PRICE_STATS_NO_ORACLE,
            },
        });
        const result = await loadPriceLanding({
            client,
            network: 'testnet',
            coin: null,
            coins: ['TLTC', 'TDOGE', 'TBTC'],
            now: NOW,
        });

        expect(result.feeds).toEqual({ coin: 'TBTC', body: PRICE_STATS.TBTC });
    });

    it('never rejects when every initial and history read fails', async () => {
        const failure = new Error('offline');
        const client = { read: vi.fn(() => Promise.reject(failure)) };

        const result = await loadPriceLanding({
            client,
            network: 'testnet',
            coin: 'TDOGE',
            coins: ['TDOGE'],
            now: NOW,
        });
        expect(result).toMatchObject({
            network: 'testnet',
            coin: 'TDOGE',
            oracleCoin: 'TDOGE',
            round: null,
            roundError: failure,
            feeds: null,
        });
        expect(result.stats).toHaveLength(3);
        expect(result.stats.every(({ body, error }) => body === null && error === failure)).toBe(true);
        await expect(result.loadFiat('USD')).resolves.toEqual({
            fiat: 'USD',
            cards: null,
            error: failure,
        });
    });
});
