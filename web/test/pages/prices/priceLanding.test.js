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
    resolveXchainFiatPrice,
} from '../../../src/pages/prices/priceLanding.js';
import {
    HISTORY_DAY_EUR,
    HISTORY_DAY_USD,
    HISTORY_HOUR_EUR,
    HISTORY_HOUR_USD,
    NOW,
    PRICE_STATS,
    PRICE_STATS_NO_ORACLE,
    RECORDED_ROUND_28942,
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

    it('derives an exact XCHAIN cross from the middle same-round market rate', () => {
        expect(resolveXchainFiatPrice({
            fiat: 'EUR',
            xchainUsd: '2.00000000',
            markets: {
                BTC: { usd: '10', fiat: '20' },
                LTC: { usd: '4', fiat: '12' },
                DOGE: { usd: '2', fiat: '200' },
            },
        })).toEqual({ price: '6.00000000', converted: true });
        expect(resolveXchainFiatPrice({
            fiat: 'EUR',
            xchainUsd: '2',
            markets: {
                BTC: { usd: '10', fiat: '20' },
                LTC: { usd: '5', fiat: '20' },
            },
        })).toEqual({ price: '6.00000000', converted: true });
        expect(resolveXchainFiatPrice({
            fiat: 'EUR',
            xchainUsd: '2',
            markets: { DOGE: { usd: '2', fiat: '10' } },
        })).toEqual({ price: '10.00000000', converted: true });
        expect(resolveXchainFiatPrice({
            fiat: 'EUR',
            direct: '9.25000000',
            xchainUsd: '2',
            markets: { BTC: { usd: '10', fiat: '20' } },
        })).toEqual({ price: '9.25000000', converted: false });
        expect(resolveXchainFiatPrice({ fiat: 'EUR', xchainUsd: '2', markets: {} })).toEqual({
            price: null,
            converted: false,
        });
    });

    it('prices XCHAIN in all twelve fiats from recorded finalized round 28942', () => {
        const round = readRound(RECORDED_ROUND_28942);
        const prices = Object.fromEntries(FIAT_ORDER.map((fiat) => [
            fiat,
            buildCard({ asset: 'XCHAIN', name: 'XChain', fiat, round, day: {}, hour: {} }).price,
        ]));

        expect(round.round).toBe(28942);
        expect(prices).toEqual({
            USD: '0.44595610',
            EUR: '0.41666922',
            GBP: '0.34867199',
            JPY: '72.18850772',
            CNY: '2.98111696',
            KRW: '594.43758192',
            INR: '41.38303024',
            CAD: '0.64040955',
            AUD: '0.68403398',
            CHF: '0.38450986',
            BRL: '2.51944432',
            MXN: '8.85061084',
        });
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

    it('converts every XCHAIN card metric with the rate from each point timestamp', () => {
        const card = buildCard({
            asset: 'XCHAIN',
            name: 'XChain',
            fiat: 'EUR',
            round: readRound(ROUND_TDOGE),
            day: HISTORY_DAY_EUR,
            hour: HISTORY_HOUR_EUR,
            usdDay: HISTORY_DAY_USD,
            usdHour: HISTORY_HOUR_USD,
        });

        expect(card.price).not.toBeNull();
        expect(card.converted).toBe(true);
        expect(card.missingText).toBeNull();
        expect(card.points).toHaveLength(101);
        expect(card.change24h).not.toBeNull();
        expect(card.sinceStart).not.toBeNull();
        expect(card.high).not.toBeNull();
        expect(card.low).not.toBeNull();
    });

    it('requires history conversion support to come from the same oracle round', () => {
        const point = (asset, quote, price, round_number) => ({
            asset,
            quote,
            source: 'oracle',
            points: [{ t: 1000, at: 1200, price, round_number }],
        });
        const body = { series: [
            point('XCHAIN', 'USD', '2', 7),
            point('BTC', 'USD', '10', 7),
            point('BTC', 'EUR', '20', 8),
        ] };

        expect(buildCard({
            asset: 'XCHAIN',
            name: 'XChain',
            fiat: 'EUR',
            round: null,
            day: body,
            hour: body,
        }).price).toBeNull();
    });

    it('uses the missing-price state when the current XCHAIN round is unavailable', () => {
        const oldPoint = (asset, quote, price) => ({
            asset,
            quote,
            source: 'oracle',
            points: [{ t: 1000, at: 1000, price, round_number: 1 }],
        });
        const history = { series: [
            oldPoint('XCHAIN', 'USD', '2'),
            oldPoint('BTC', 'USD', '10'),
            oldPoint('BTC', 'EUR', '20'),
        ] };
        const round = readRound({ data: [{
            status: 'finalized',
            round_number: 2,
            coin_pair: 'BTC/USD',
            price: '11',
            block_timestamp: 2000,
        }] });
        const card = buildCard({
            asset: 'XCHAIN',
            name: 'XChain',
            fiat: 'EUR',
            round,
            day: history,
            hour: history,
        });

        expect(card.price).toBeNull();
        expect(card.converted).toBe(false);
        expect(card.missingText).toBe('No XCHAIN/EUR price from the oracle yet.');
        expect(card.points).toEqual([{ t: 1000, value: 4 }]);

        const noRound = buildCard({
            asset: 'XCHAIN',
            name: 'XChain',
            fiat: 'EUR',
            round: null,
            day: history,
            hour: history,
        });

        expect(noRound.price).toBeNull();
        expect(noRound.converted).toBe(false);
        expect(noRound.missingText).toBe('No XCHAIN/EUR price from the oracle yet.');
        expect(noRound.points).toEqual([{ t: 1000, value: 4 }]);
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

    it('loads two histories with conversion support and memoizes a successful fiat', async () => {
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
                convert: 'XCHAIN',
                from: (Math.floor(NOW / 86400) - 100) * 86400,
            },
            {
                assets: 'BTC,LTC,DOGE,XCHAIN',
                interval: 'hour',
                fiat: 'USD',
                quote: 'USD',
                convert: 'XCHAIN',
                from: NOW - 90000,
            },
        ]);
    });

    it('keeps the history request count constant for a non-USD conversion', async () => {
        const client = fixtureClient();
        const result = await loadPriceLanding({
            client,
            network: 'testnet',
            coin: 'TDOGE',
            coins: ['TDOGE'],
            now: NOW,
        });

        const loaded = await result.loadFiat('EUR');
        expect(loaded.cards[3].converted).toBe(true);
        expect(callsFor(client, 'priceHistory')).toHaveLength(2);
        expect(callsFor(client, 'priceHistory').every(([, , options]) => (
            options.query.convert === 'XCHAIN'
        ))).toBe(true);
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
