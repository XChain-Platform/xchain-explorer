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
 **********************************************************************/

'use strict';

const NULL_WHILE_COUNTING = 'null while the indexer is still counting';
const DECIMAL_STRING = { type: 'string', pattern: '^[0-9]+(\\.[0-9]+)?$' };
const NULLABLE_STRING = { type: ['string', 'null'] };
const COUNTER = { type: 'integer', minimum: 0 };

const SCHEMAS = {
    SwapStatsMatch: {
        type: 'object',
        properties: {
            action_index:      DECIMAL_STRING,
            block_index:       { type: 'integer' },
            block_time:        { type: 'integer' },
            give_action_index: DECIMAL_STRING,
            get_action_index:  DECIMAL_STRING,
            give_coin:         NULLABLE_STRING,
            give_tick:         NULLABLE_STRING,
            give_amount:       DECIMAL_STRING,
            get_coin:          NULLABLE_STRING,
            get_tick:          NULLABLE_STRING,
            get_amount:        DECIMAL_STRING,
            give_ownership:    { type: 'boolean' },
            get_ownership:     { type: 'boolean' },
            memo:              NULLABLE_STRING,
        },
        required: [
            'action_index', 'block_index', 'block_time', 'give_action_index',
            'get_action_index', 'give_coin', 'give_tick', 'give_amount',
            'get_coin', 'get_tick', 'get_amount', 'give_ownership',
            'get_ownership', 'memo',
        ],
    },
    SwapStatsPair: {
        type: 'object',
        properties: {
            rank:      { type: 'integer', minimum: 1 },
            a_coin:    NULLABLE_STRING,
            a_tick:    NULLABLE_STRING,
            b_coin:    NULLABLE_STRING,
            b_tick:    NULLABLE_STRING,
            swaps:     COUNTER,
            last_time: { type: 'integer' },
        },
        required: ['rank', 'a_coin', 'a_tick', 'b_coin', 'b_tick', 'swaps', 'last_time'],
    },
    SwapStatsResponse: {
        type: 'object',
        properties: {
            coin: { type: 'string' },
            now:  { type: 'integer' },
            swaps: {
                type: ['object', 'null'],
                description: NULL_WHILE_COUNTING,
                properties: {
                    total: COUNTER,
                    live:  COUNTER,
                    by_state: {
                        type: 'object',
                        properties: {
                            open: COUNTER, cancelling: COUNTER, expiring: COUNTER,
                            complete: COUNTER, cancelled: COUNTER, expired: COUNTER,
                            invalid: COUNTER, unknown: COUNTER,
                        },
                        required: [
                            'open', 'cancelling', 'expiring', 'complete',
                            'cancelled', 'expired', 'invalid', 'unknown',
                        ],
                    },
                },
                required: ['total', 'live', 'by_state'],
            },
            next_expiry: {
                type: ['object', 'null'],
                description: NULL_WHILE_COUNTING,
                properties: {
                    action_index: DECIMAL_STRING,
                    expiration:   { type: 'integer' },
                },
                required: ['action_index', 'expiration'],
            },
            matches: {
                type: 'object',
                properties: {
                    total: {
                        type: ['integer', 'null'],
                        minimum: 0,
                        description: NULL_WHILE_COUNTING,
                    },
                    latest: {
                        oneOf: [
                            { type: 'null' },
                            { $ref: '#/components/schemas/SwapStatsMatch' },
                        ],
                    },
                },
                required: ['total', 'latest'],
            },
            top_pairs: {
                type: ['array', 'null'],
                maxItems: 5,
                items: { $ref: '#/components/schemas/SwapStatsPair' },
                description: NULL_WHILE_COUNTING,
            },
            runtime: { type: 'string', description: 'Server-side render time, present on every JSON response' },
            counting: {
                type: 'array',
                items: { type: 'string' },
                description: 'counter families still being built; their sections are null',
            },
        },
        required: ['coin', 'now', 'swaps', 'next_expiry', 'matches', 'top_pairs', 'counting'],
    },
};

const ROUTE = [
    '/{COIN}/api/stats/swaps',
    'getSwapStats',
    null,
    'Markets',
    'Swap landing stats for one coin: swap counts by state, the open count and the soonest expiry, the match total and the newest valid match, and the 5 most swapped token pairs. Five statements whatever the row count; cached per coin for up to a minute',
    { schema: { $ref: '#/components/schemas/SwapStatsResponse' } },
];

module.exports = { ROUTE, SCHEMAS };
