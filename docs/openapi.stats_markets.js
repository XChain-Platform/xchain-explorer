/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

'use strict';

const ROUTE = [
    '/{COIN}/api/stats/markets',
    'getMarketStats',
    null,
    'Markets',
    'Market overview for one coin: pairs listed, with a last price and active in the last 24 hours, order fills, the 24 hour volume quoted in the chain coin, the top 5 pairs by 24 hour volume, the top 5 movers by 24 hour change, up to 10 priced pairs, the 5 newest pairs and the last valid trade. Cached per coin for up to a minute',
    { schema: { $ref: '#/components/schemas/MarketStatsResponse' } },
];

const SCHEMAS = {
    MarketStatsResponse: {
        type: 'object',
        properties: {
            coin: { type: 'string' },
            tip: {
                type: 'object',
                properties: {
                    block: { type: 'integer' },
                    time:  { type: 'integer' },
                },
                required: ['block', 'time'],
            },
            markets_total: {
                type: ['integer', 'null'],
                description: 'null while the indexer is still counting',
            },
            priced_total: {
                type: ['integer', 'null'],
                description: 'null while the indexer is still counting',
            },
            active_24h_total: {
                type: ['integer', 'null'],
                description: 'null while the indexer is still counting',
            },
            fills_total: {
                type: ['integer', 'null'],
                description: 'null while the indexer is still counting',
            },
            native_volume_24h: {
                type: ['string', 'null'],
                pattern: '^[0-9]+(\\.[0-9]+)?$',
                description: 'null while the indexer is still counting',
            },
            top_volume: {
                type: ['array', 'null'],
                items: { $ref: '#/components/schemas/MarketStatsEntry' },
                description: 'null while the indexer is still counting',
            },
            movers: {
                type: ['array', 'null'],
                items: { $ref: '#/components/schemas/MarketStatsEntry' },
                description: 'null while the indexer is still counting',
            },
            priced: {
                type: ['array', 'null'],
                items: { $ref: '#/components/schemas/MarketStatsEntry' },
                description: 'null while the indexer is still counting',
            },
            newest: {
                type: 'array',
                items: { $ref: '#/components/schemas/MarketStatsEntry' },
            },
            last_trade: {
                oneOf: [
                    { $ref: '#/components/schemas/MarketStatsTrade' },
                    { type: 'null' },
                ],
            },
            runtime: { type: 'string', description: 'Server-side render time, present on every JSON response' },
            counting: {
                type: 'array',
                items: { type: 'string' },
                description: 'counter families still being built; their sections are null',
            },
        },
        required: [
            'coin', 'tip', 'markets_total', 'priced_total', 'active_24h_total',
            'fills_total', 'native_volume_24h', 'top_volume', 'movers', 'priced',
            'newest', 'last_trade', 'counting',
        ],
    },
    MarketStatsEntry: {
        type: 'object',
        properties: {
            rank:       { type: 'integer', minimum: 1 },
            id:         { type: 'integer' },
            tick1:      { type: 'string' },
            tick2:      { type: 'string' },
            price:      { type: 'string', pattern: '^[0-9]+(\\.[0-9]+)?$' },
            bid:        { type: 'string', pattern: '^[0-9]+(\\.[0-9]+)?$' },
            ask:        { type: 'string', pattern: '^[0-9]+(\\.[0-9]+)?$' },
            change_24h: { type: 'string', pattern: '^-?[0-9]+(\\.[0-9]+)?$' },
            volume_24h: { type: 'string', pattern: '^[0-9]+(\\.[0-9]+)?$' },
        },
        required: ['rank', 'id', 'tick1', 'tick2', 'price', 'bid', 'ask', 'change_24h', 'volume_24h'],
    },
    MarketStatsTrade: {
        type: 'object',
        properties: {
            market_id:   { type: ['integer', 'null'] },
            tick1:       { type: 'string' },
            tick2:       { type: 'string' },
            type:        { type: 'string', enum: ['buy', 'sell'] },
            price:       { type: 'string', pattern: '^[0-9]+(\\.[0-9]+)?$' },
            amount:      { type: 'string', pattern: '^[0-9]+(\\.[0-9]+)?$' },
            action_index: { type: 'integer' },
            block_index: { type: 'integer' },
            block_time:  { type: 'integer' },
        },
        required: [
            'market_id', 'tick1', 'tick2', 'type', 'price', 'amount',
            'action_index', 'block_index', 'block_time',
        ],
    },
};

module.exports = { ROUTE, SCHEMAS };
