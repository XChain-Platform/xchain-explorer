/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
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
 * XChain Explorer - action activity OpenAPI entry
 *
 ********************************************************************/

'use strict';

const SENDERS = {
    type: ['integer', 'null'],
    description: 'Distinct senders; null while the indexer is still counting'
};

const RECENT_PERIOD = {
    type: 'object',
    properties: {
        actions: { type: 'integer' },
        senders: SENDERS
    },
    required: ['actions', 'senders']
};

const ActivityStatsResponse = {
    type: 'object',
    description: 'Action activity for one coin over the 30 UTC days ending at the indexer tip.',
    properties: {
        coin: { type: 'string' },
        tip: {
            type: 'object',
            properties: {
                block: { type: 'integer' },
                time: { type: 'integer', description: 'Unix time of the tip block' }
            },
            required: ['block', 'time']
        },
        window: {
            type: 'object',
            properties: {
                days: { type: 'integer' },
                from_time: { type: 'integer', description: 'First UTC day, unix seconds' },
                to_time: { type: 'integer', description: 'Tip block time, unix seconds' }
            },
            required: ['days', 'from_time', 'to_time']
        },
        recent: {
            type: 'object',
            properties: {
                h24: RECENT_PERIOD,
                d7: RECENT_PERIOD,
                d30: RECENT_PERIOD
            },
            required: ['h24', 'd7', 'd30']
        },
        by_type: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    action: { type: 'string' },
                    count: { type: 'integer' }
                },
                required: ['action', 'count']
            }
        },
        days: {
            type: 'array',
            maxItems: 30,
            items: {
                type: 'object',
                properties: {
                    t: { type: 'integer', description: 'UTC midnight, unix seconds' },
                    count: { type: 'integer' }
                },
                required: ['t', 'count']
            }
        },
        counting: {
            type: 'array',
            items: { type: 'string' },
            description: 'Counter families still being built; their sections are null'
        },
        runtime: { type: 'string', description: 'Server-side render time, present on every JSON response' }
    },
    required: ['coin', 'tip', 'window', 'recent', 'by_type', 'days', 'counting']
};

const ROUTE = [
    '/{COIN}/api/stats/activity',
    'getActivityStats',
    null,
    'Network',
    'Action activity for one coin: actions and distinct senders in the last 24 hours, 7 days and 30 days, the 30-day count per action type, and 30 UTC daily counts. Cached per coin for up to a minute',
    { schema: { $ref: '#/components/schemas/ActivityStatsResponse' } }
];

const SCHEMAS = { ActivityStatsResponse };

module.exports = { ROUTE, SCHEMAS };
