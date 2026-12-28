// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export const NOW = 1796518000;

const FIATS = ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'KRW', 'INR', 'CAD', 'AUD', 'CHF', 'BRL', 'MXN'];
const ROUND_PRICES = {
    BTC: ['43198.00000000', '39800.00000000', '34500.00000000', '6480000.00000000', '312000.00000000', '63200000.00000000', '3590000.00000000', '58700.00000000', '66100.00000000', '34700.00000000', '229000.00000000', '747000.00000000'],
    LTC: ['32.55000000', '29.99000000', '26.01000000', '4880.00000000', '235.00000000', '47600.00000000', '2700.00000000', '44.25000000', '49.82000000', '26.15000000', '172.50000000', '563.00000000'],
    DOGE: ['0.04473100', '0.04121000', '0.03575000', '6.71000000', '0.32300000', '65.35000000', '3.71000000', '0.06080000', '0.06845000', '0.03595000', '0.23700000', '0.77300000'],
};

function snapshot(asset, fiat, price, round = '14404', timestamp = '1796517520') {
    return {
        round_number: round,
        coin_pair: `${asset}/${fiat}`,
        price,
        block_timestamp: timestamp,
        validator_count: 3,
        consensus_round: 1,
        status: 'finalized',
    };
}

const currentRound = Object.entries(ROUND_PRICES).flatMap(([asset, prices]) => (
    FIATS.map((fiat, index) => snapshot(asset, fiat, prices[index]))
));
currentRound.splice(1, 0, snapshot('XCHAIN', 'USD', '0.79968000'));

export const ROUND_TDOGE = {
    data: [
        ...currentRound,
        snapshot('BTC', 'USD', '43001.00000000', '14403', '1796517000'),
        snapshot('LTC', 'USD', '32.40000000', '14403', '1796517000'),
        snapshot('DOGE', 'USD', '0.04450000', '14403', '1796517000'),
    ],
    total: 40,
};

const RECORDED_PRICES = {
    BTC: ['49349.00000000', '46122.10000000', '38596.60000000', '7988299.00000000', '329887.04662833', '65779793.63930000', '4716720.50000000', '70867.00000000', '75694.42984664', '42549.42868184', '278840.36560250', '979398.63171733'],
    LTC: ['42.10000000', '39.29700000', '32.91600000', '6808.00000000', '281.21127379', '56073.67734750', '3906.71990592', '60.41985044', '64.60629019', '36.26994893', '237.78579340', '834.88281747'],
    DOGE: ['0.04879620', '0.04559165', '0.03812603', '7.90007825', '0.32625231', '65.05377993', '4.51307500', '0.07008100', '0.07481584', '0.04207708', '0.27567581', '0.96860655'],
};

export const RECORDED_ROUND_28942 = {
    data: [
        snapshot('XCHAIN', 'USD', '0.44595610', '28942', '1798332000'),
        ...Object.entries(RECORDED_PRICES).flatMap(([asset, prices]) => (
            FIATS.map((fiat, index) => snapshot(asset, fiat, prices[index], '28942', '1798332000'))
        )),
    ],
    total: 54427,
};

const DAY_START = 1787875200;

function dayPoints(asset) {
    const values = {
        BTC: { 0: '77643.90', 20: '86514.44', 99: '42844.12', 100: '43509.87', default: '60000.00' },
        LTC: { 0: '49.28', 30: '71.91', 99: '32.14', 100: '32.41', default: '50.00' },
        DOGE: { 0: '0.08509600', 25: '0.10064000', 99: '0.04438000', 100: '0.04514240', default: '0.07000000' },
        XCHAIN: { default: '0.79968000' },
    }[asset];
    return Array.from({ length: 101 }, (_, index) => {
        const t = DAY_START + (index * 86400);
        return { t, price: values[index] ?? values.default, at: t + 86000, round_number: index + 1 };
    });
}

function series(asset, fiat, points) {
    return { asset, source: 'oracle', pair: `${asset}/${fiat}`, quote: fiat, points };
}

function history(interval, fiat, entries, missing = []) {
    return {
        interval,
        interval_seconds: interval === 'day' ? 86400 : 3600,
        from: interval === 'day' ? DAY_START : NOW - 90000,
        to: NOW,
        fiat,
        quote: fiat,
        sources: ['oracle'],
        series: entries,
        missing,
    };
}

export const HISTORY_DAY_USD = history('day', 'USD', (
    ['BTC', 'LTC', 'DOGE', 'XCHAIN'].map((asset) => series(asset, 'USD', dayPoints(asset)))
));

const HOUR_PRICES = {
    BTC: ['50000.00', '44672.00', '44000.00', '43500.00', '43198.00'],
    LTC: ['40.00', '33.69', '33.20', '32.80', '32.55'],
    DOGE: ['0.05000000', '0.04600000', '0.04550000', '0.04500000', '0.04473100'],
    XCHAIN: ['0.79968000', '0.79968000', '0.79968000', '0.79968000', '0.79968000'],
};
const HOUR_AT = [
    1796517520 - 86400 - 4200,
    1796517520 - 86400 - 600,
    1796517520 - 3600,
    1796517520 - 1800,
    1796517520 - 300,
];

function hourPoints(asset) {
    return HOUR_AT.map((at, index) => ({
        t: Math.floor(at / 3600) * 3600,
        price: HOUR_PRICES[asset][index],
        at,
        round_number: index + 1,
    }));
}

export const HISTORY_HOUR_USD = history('hour', 'USD', (
    ['BTC', 'LTC', 'DOGE', 'XCHAIN'].map((asset) => series(asset, 'USD', hourPoints(asset)))
));

const EUR_PRICES = {
    BTC: '39800.00000000',
    LTC: '29.99000000',
    DOGE: '0.04121000',
};

export const HISTORY_DAY_EUR = history('day', 'EUR', [
    ...Object.entries(EUR_PRICES).map(([asset, price]) => series(asset, 'EUR', Array.from({ length: 101 }, (_, index) => {
        const t = DAY_START + (index * 86400);
        return { t, price, at: t + 86000, round_number: index + 1 };
    }))),
    ...HISTORY_DAY_USD.series,
], ['XCHAIN']);

export const HISTORY_HOUR_EUR = history('hour', 'EUR', [
    ...Object.entries(EUR_PRICES).map(([asset, price]) => series(asset, 'EUR', HOUR_AT.map((at, index) => ({
        t: Math.floor(at / 3600) * 3600,
        price,
        at,
        round_number: index + 1,
    })))),
    ...HISTORY_HOUR_USD.series,
], ['XCHAIN']);

const FEEDS = [
    {
        tick: 'MGRTEST',
        fiat: 'USD',
        coin: 'DOGE',
        source_chain: 'DOGE',
        source_address: 'ndDEAAyn7DcGeaQ6chBWH2vaSdYAXVGNhc',
        value: '0.1',
        updates: 4,
        block_time: 1795635877,
        effective_at: 1795722277,
    },
    {
        tick: '^10',
        fiat: 'USD',
        coin: 'LTC',
        source_chain: 'LTC',
        source_address: 'tltc1q4w84f4772kj0jmwxtya0d7a99v725xuetx509n',
        value: '1.23',
        updates: 1,
        block_time: 1791301891,
        effective_at: 1791388291,
    },
    {
        tick: 'FLAM1N-H0T-CHEET0S',
        fiat: 'USD',
        coin: 'DOGE',
        source_chain: 'DOGE',
        source_address: 'nmUN3SanVb323ZECB4fVWtrrWoCmxgmVoL',
        value: '1',
        updates: 1,
        block_time: 1790463161,
        effective_at: 1790549561,
    },
];

function stats(coin, batches) {
    return {
        coin,
        batches,
        oracle_available: true,
        feeds_total: 3,
        publishers: 3,
        updates: 6,
        feeds: FEEDS.map((feed) => ({ ...feed })),
    };
}

export const PRICE_STATS = {
    TBTC: stats('TBTC', { total: 0, newest: null }),
    TLTC: stats('TLTC', { total: 0, newest: null }),
    TDOGE: stats('TDOGE', {
        total: 4516,
        newest: {
            first_round: 14394,
            last_round: 14399,
            block: 68139589,
            time: 1796515136,
        },
    }),
};

export const PRICE_STATS_NO_ORACLE = {
    coin: 'TDOGE',
    batches: PRICE_STATS.TDOGE.batches,
    oracle_available: false,
    feeds_total: null,
    publishers: null,
    updates: null,
    feeds: null,
};
