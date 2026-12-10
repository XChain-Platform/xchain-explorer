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
 **********************************************************************
 *
 * XChain Explorer - price statistics OpenAPI entry
 *
 ********************************************************************/

'use strict';

const ROUTE = [
    '/{COIN}/api/stats/prices',
    'getPriceStats',
    null,
    'Prices',
    'Price oracle summary for one coin: the count of valid validator price batches anchored on this chain with the newest batch window, and the user token price feeds (one per publisher, token and fiat, newest first, up to 12) with their latest value and update count. Cached per coin for up to a minute',
    { schema: { $ref: '#/components/schemas/PriceStatsResponse' } }
];

const SCHEMAS = {
    PriceStatsResponse: {
        type: 'object',
        properties: {
            coin: { type: 'string' },
            batches: {
                type: 'object',
                properties: {
                    total: { type: 'integer' },
                    newest: {
                        type: ['object', 'null'],
                        properties: {
                            first_round: { type: 'integer' },
                            last_round: { type: 'integer' },
                            block: { type: 'integer' },
                            time: { type: 'integer' }
                        },
                        required: ['first_round', 'last_round', 'block', 'time']
                    }
                },
                required: ['total', 'newest']
            },
            oracle_available: { type: 'boolean' },
            feeds_total: { type: ['integer', 'null'] },
            publishers: { type: ['integer', 'null'] },
            updates: { type: ['integer', 'null'] },
            feeds: {
                type: ['array', 'null'],
                maxItems: 12,
                items: { $ref: '#/components/schemas/PriceFeedEntry' }
            },
            runtime: { type: 'string' }
        },
        required: [
            'coin', 'batches', 'oracle_available', 'feeds_total', 'publishers', 'updates', 'feeds'
        ]
    },
    PriceFeedEntry: {
        type: 'object',
        properties: {
            tick: { type: 'string' },
            fiat: { type: 'string' },
            coin: { type: 'string' },
            source_chain: { type: 'string' },
            source_address: { type: 'string' },
            value: { type: 'string', pattern: '^[0-9]+(\\.[0-9]+)?$' },
            updates: { type: 'integer' },
            block_time: { type: 'integer' },
            effective_at: { type: 'integer' }
        },
        required: [
            'tick', 'fiat', 'coin', 'source_chain', 'source_address',
            'value', 'updates', 'block_time', 'effective_at'
        ]
    }
};

module.exports = { ROUTE, SCHEMAS };
