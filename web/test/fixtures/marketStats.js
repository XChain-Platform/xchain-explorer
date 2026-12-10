// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

function market(rank, id, tick1, tick2, price, overrides = {}) {
    return {
        rank,
        id,
        tick1,
        tick2,
        price,
        bid: '0',
        ask: '0',
        change_24h: '0',
        volume_24h: '0',
        ...overrides,
    };
}

const TBTC = {
    coin: 'TBTC',
    tip: { block: 0, time: 0 },
    markets_total: 4,
    priced_total: 2,
    active_24h_total: 0,
    fills_total: 2,
    native_volume_24h: '0',
    top_volume: [],
    movers: [],
    priced: [
        market(1, 3, 'CARDRARE', 'BTC', '0.00002'),
        market(2, 1, 'CARDCOMMON', 'JAVIERTEST', '100'),
    ],
    newest: [
        market(1, 4, 'XCHAIN', 'BTC', '0'),
        market(2, 3, 'CARDRARE', 'BTC', '0.00002'),
        market(3, 2, 'CARDRARE', 'JAVIERTEST', '0'),
        market(4, 1, 'CARDCOMMON', 'JAVIERTEST', '100'),
    ],
    last_trade: {
        market_id: 3,
        tick1: 'CARDRARE',
        tick2: 'BTC',
        type: 'sell',
        price: '0.00002',
        amount: '1',
        action_index: 316,
        block_index: 152569,
        block_time: 1789509104,
    },
};

const TLTC = {
    coin: 'TLTC',
    tip: { block: 0, time: 0 },
    markets_total: 1,
    priced_total: 0,
    active_24h_total: 0,
    fills_total: 0,
    native_volume_24h: '0',
    top_volume: [],
    movers: [],
    priced: [],
    newest: [market(1, 10185, 'PLGTEST', 'LTC', '0')],
    last_trade: null,
};

const TDOGE = {
    coin: 'TDOGE',
    tip: { block: 67990000, time: 1796510739 },
    markets_total: 7,
    priced_total: 4,
    active_24h_total: 0,
    fills_total: 8,
    native_volume_24h: '0',
    top_volume: [],
    movers: [],
    priced: [
        market(1, 5, 'VILLAR', 'CHIGUIREITOR', '2', { bid: '1.5', ask: '1.5' }),
        market(2, 4, 'DOGESWAP', 'MGRTEST', '1'),
        market(3, 3, 'SWAPTEST', 'DOGE', '3'),
        market(4, 2, 'DOGESWAP', 'DOGE', '0.021'),
    ],
    newest: [
        market(1, 8, 'DOGE', 'PLGDOGE', '0'),
        market(2, 7, 'DOGE', 'XCHAIN', '0'),
        market(3, 6, 'WSIXFIVEOHUP', 'XCHAIN', '0'),
        market(4, 5, 'VILLAR', 'CHIGUIREITOR', '2'),
        market(5, 4, 'DOGESWAP', 'MGRTEST', '1'),
    ],
    last_trade: {
        market_id: 5,
        tick1: 'VILLAR',
        tick2: 'CHIGUIREITOR',
        type: 'sell',
        price: '2',
        amount: '1',
        action_index: 4352,
        block_index: 67962552,
        block_time: 1791067539,
    },
};

export const MARKET_STATS = { TBTC, TLTC, TDOGE };

const activeVillar = {
    ...TDOGE.priced[0],
    rank: 1,
    change_24h: '25',
    volume_24h: '12.5',
};
const activeSwapTest = {
    ...TDOGE.priced[2],
    rank: 2,
    change_24h: '-10',
    volume_24h: '4',
};

export const MARKET_STATS_ACTIVE_TDOGE = {
    ...TDOGE,
    active_24h_total: 2,
    native_volume_24h: '4',
    top_volume: [{ ...activeVillar }, { ...activeSwapTest }],
    movers: [{ ...activeVillar }, { ...activeSwapTest }],
};
