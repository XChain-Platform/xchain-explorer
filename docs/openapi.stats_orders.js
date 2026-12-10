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

const COUNTER = { type: 'integer', minimum: 0 };

const ORDER_STATE_COUNTS = {
    type: ['object', 'null'],
    description: NULL_WHILE_COUNTING,
    properties: {
        open:       COUNTER,
        cancelling: COUNTER,
        expiring:   COUNTER,
        complete:   COUNTER,
        expired:    COUNTER,
        cancelled:  COUNTER,
        invalid:    COUNTER,
        unknown:    COUNTER,
    },
    required: ['open', 'cancelling', 'expiring', 'complete', 'expired', 'cancelled', 'invalid', 'unknown'],
};

const INVALID_REASON = {
    type: 'object',
    properties: {
        status: { type: 'string' },
        count:  COUNTER,
    },
    required: ['status', 'count'],
};

const TIME_BUCKET = {
    type: 'object',
    properties: {
        t:     { type: 'integer' },
        count: COUNTER,
    },
    required: ['t', 'count'],
};

const SCHEMAS = {
    OrderStatsResponse: {
        type: 'object',
        properties: {
            coin: { type: 'string' },
            now:  { type: 'integer' },
            orders: {
                type: 'object',
                properties: {
                    total:           { type: ['integer', 'null'], minimum: 0, description: NULL_WHILE_COUNTING },
                    first_time:      { type: ['integer', 'null'] },
                    last_time:       { type: ['integer', 'null'] },
                    by_state:        ORDER_STATE_COUNTS,
                    invalid_reasons: {
                        type: ['array', 'null'],
                        items: INVALID_REASON,
                        description: NULL_WHILE_COUNTING,
                    },
                    invalid_other: { type: ['integer', 'null'], minimum: 0, description: NULL_WHILE_COUNTING },
                    weeks_from:    { type: 'integer' },
                    weekly: {
                        type: ['array', 'null'],
                        items: TIME_BUCKET,
                        description: NULL_WHILE_COUNTING,
                    },
                    days_from: { type: 'integer' },
                    daily: {
                        type: ['array', 'null'],
                        items: TIME_BUCKET,
                        description: NULL_WHILE_COUNTING,
                    },
                },
                required: [
                    'total', 'first_time', 'last_time', 'by_state', 'invalid_reasons', 'invalid_other',
                    'weeks_from', 'weekly', 'days_from', 'daily',
                ],
            },
            matches: {
                type: ['object', 'null'],
                description: NULL_WHILE_COUNTING,
                properties: {
                    total:           COUNTER,
                    instant_settled: COUNTER,
                    coinpay_settled: COUNTER,
                    coinpay_waiting: COUNTER,
                    coinpay_expired: COUNTER,
                    other:           COUNTER,
                },
                required: ['total', 'instant_settled', 'coinpay_settled', 'coinpay_waiting', 'coinpay_expired', 'other'],
            },
            runtime:  { type: 'string', description: 'Server-side render time, present on every JSON response' },
            counting: {
                type: 'array',
                items: { type: 'string' },
                description: 'counter families still being built; their sections are null',
            },
        },
        required: ['coin', 'now', 'orders', 'matches', 'counting'],
    },
};

const ROUTE = [
    '/{COIN}/api/stats/orders',
    'getOrderStats',
    null,
    'Markets',
    'Order landing stats for one coin: order counts by state with the reasons invalid orders were refused, new orders per week (up to 104 weeks) and per day (last 14 days), and order matches by how they settled. Two statements whatever the row count; cached per coin for up to a minute',
    { schema: { $ref: '#/components/schemas/OrderStatsResponse' } },
];

module.exports = { ROUTE, SCHEMAS };
