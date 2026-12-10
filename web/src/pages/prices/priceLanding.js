// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { NETWORK_COINS } from '../../api/networks.js';

export const FIAT_ORDER = Object.freeze([
    'USD', 'EUR', 'GBP', 'JPY', 'CNY', 'KRW', 'INR', 'CAD', 'AUD', 'CHF', 'BRL', 'MXN',
]);

export const COIN_CARDS = Object.freeze([
    Object.freeze({ asset: 'BTC', name: 'Bitcoin' }),
    Object.freeze({ asset: 'LTC', name: 'Litecoin' }),
    Object.freeze({ asset: 'DOGE', name: 'Dogecoin' }),
    Object.freeze({ asset: 'XCHAIN', name: 'XChain' }),
]);

export function priceText(value) {
    const number = Number(value);
    if (number === 0) return '0';
    if (number >= 1000) {
        return number.toLocaleString('en-US', { maximumFractionDigits: 0 });
    }
    if (number >= 1) {
        return number.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
    }
    return number.toLocaleString('en-US', { maximumSignificantDigits: 5 });
}

export function changeOf(current, base) {
    if (current === null || current === undefined || base === null || base === undefined) return null;
    const currentNumber = Number(current);
    const baseNumber = Number(base);
    if (!Number.isFinite(currentNumber) || !Number.isFinite(baseNumber) || baseNumber === 0) return null;

    const pct = ((currentNumber - baseNumber) / baseNumber) * 100;
    const rounded = pct.toFixed(2);
    const numericRounded = Number(rounded);
    const roundedText = numericRounded === 0 ? '0.00' : rounded;
    const text = `${numericRounded > 0 ? '+' : ''}${roundedText}%`;
    const direction = numericRounded > 0 ? 'up' : numericRounded < 0 ? 'down' : 'flat';
    return { pct, text, direction };
}

export function dayLabel(t) {
    return new Date(Number(t) * 1000).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
    });
}

export function readRound(body) {
    const rows = Array.isArray(body?.data) ? body.data : [];
    const finalized = rows.filter((row) => row?.status === 'finalized');
    if (finalized.length === 0) return null;

    const first = finalized[0];
    const prices = {};
    const fiatSet = new Set();
    for (const row of finalized) {
        if (!row.coin_pair || Object.hasOwn(prices, row.coin_pair)) continue;
        prices[row.coin_pair] = row.price;
        const separator = row.coin_pair.lastIndexOf('/');
        if (separator >= 0) fiatSet.add(row.coin_pair.slice(separator + 1));
    }
    const ordered = FIAT_ORDER.filter((fiat) => fiatSet.delete(fiat));
    const fiats = [...ordered, ...[...fiatSet].sort((left, right) => left.localeCompare(right))];

    return {
        round: Number(first.round_number),
        time: Number(first.block_timestamp),
        validators: Number(first.validator_count),
        fiats,
        prices,
    };
}

function oracleSeries(body, asset, fiat) {
    return (Array.isArray(body?.series) ? body.series : []).find((entry) => (
        entry?.source === 'oracle'
        && entry.asset === asset
        && entry.quote === fiat
    ));
}

export function buildCard({ asset, name, fiat, round, day, hour }) {
    const pair = `${asset}/${fiat}`;
    const dailyPoints = oracleSeries(day, asset, fiat)?.points || [];
    const hourlyPoints = oracleSeries(hour, asset, fiat)?.points || [];
    const roundPrice = round?.prices?.[pair];
    const price = roundPrice ?? hourlyPoints.at(-1)?.price ?? null;
    const cutoff = Number.isFinite(round?.time) ? round.time - 86400 : null;
    const basePoint = cutoff === null ? null : hourlyPoints.reduce((latest, point) => (
        Number(point.at) <= cutoff && (!latest || Number(point.at) > Number(latest.at))
            ? point
            : latest
    ), null);
    const change24h = changeOf(price, basePoint?.price);
    const sinceStart = changeOf(price, dailyPoints[0]?.price);
    const values = dailyPoints.map((point) => Number(point.price)).filter(Number.isFinite);
    let missingText = null;
    if (price === null) {
        missingText = round?.prices?.[`${asset}/USD`] !== undefined
            ? `The oracle publishes ${asset} in USD only.`
            : `No ${asset}/${fiat} price from the oracle yet.`;
    }

    return {
        asset,
        name,
        pair,
        fiat,
        price,
        priceLabel: price === null ? null : priceText(price),
        change24h,
        sinceStart,
        sinceLabel: dailyPoints[0] ? `since ${dayLabel(dailyPoints[0].t)}` : null,
        points: dailyPoints.map((point) => ({ t: point.t, value: Number(point.price) })),
        high: values.length ? priceText(Math.max(...values)) : null,
        low: values.length ? priceText(Math.min(...values)) : null,
        tone: sinceStart?.direction ?? 'flat',
        missingText,
    };
}

function resultOf(read) {
    return Promise.resolve()
        .then(read)
        .then((body) => ({ body, error: null }))
        .catch((error) => ({ body: null, error }));
}

export async function loadPriceLanding({
    client,
    network,
    coin,
    coins,
    now = Math.floor(Date.now() / 1000),
}) {
    const statsCoins = coin ? [...(NETWORK_COINS[network] || [])] : [...(coins || [])];
    const oracleCoin = coin || coins?.[0] || null;
    const roundRead = resultOf(() => client.read(
        'priceSnapshots',
        { COIN: oracleCoin },
        { query: { limit: 100 } },
    ));
    const statsReads = statsCoins.map((statsCoin) => resultOf(() => (
        client.read('priceStats', { COIN: statsCoin })
    )));
    const [snapshot, statsResults] = await Promise.all([
        roundRead,
        Promise.all(statsReads),
    ]);
    const stats = statsCoins.map((statsCoin, index) => ({
        coin: statsCoin,
        body: statsResults[index].body,
        error: statsResults[index].error,
    }));
    const oracleStats = stats.find((entry) => entry.coin === oracleCoin && entry.body);
    const fallbackStats = stats.find((entry) => entry.body?.oracle_available === true);
    const feedStats = oracleStats || fallbackStats;
    const round = snapshot.error ? null : readRound(snapshot.body);
    const successfulFiats = new Map();

    function loadFiat(fiat) {
        if (successfulFiats.has(fiat)) return successfulFiats.get(fiat);

        const daily = resultOf(() => client.read(
            'priceHistory',
            { COIN: oracleCoin },
            {
                query: {
                    assets: 'BTC,LTC,DOGE,XCHAIN',
                    interval: 'day',
                    fiat,
                    quote: fiat,
                    from: (Math.floor(now / 86400) - 100) * 86400,
                },
            },
        ));
        const hourly = resultOf(() => client.read(
            'priceHistory',
            { COIN: oracleCoin },
            {
                query: {
                    assets: 'BTC,LTC,DOGE,XCHAIN',
                    interval: 'hour',
                    fiat,
                    quote: fiat,
                    from: now - 90000,
                },
            },
        ));
        const loaded = Promise.all([daily, hourly]).then(([dayResult, hourResult]) => {
            const error = dayResult.error || hourResult.error;
            if (error) return { fiat, cards: null, error };
            return {
                fiat,
                cards: COIN_CARDS.map(({ asset, name }) => buildCard({
                    asset,
                    name,
                    fiat,
                    round,
                    day: dayResult.body,
                    hour: hourResult.body,
                })),
            };
        });
        successfulFiats.set(fiat, loaded);
        void loaded.then((result) => {
            if (result.error) successfulFiats.delete(fiat);
        });
        return loaded;
    }

    return {
        now,
        network,
        coin,
        oracleCoin,
        round,
        roundError: snapshot.error,
        stats,
        feeds: feedStats ? { coin: feedStats.coin, body: feedStats.body } : null,
        loadFiat,
    };
}
