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
 * OpenAPI route and response schema for contract execution statistics.
 ********************************************************************/

'use strict';

const COUNTING_DESCRIPTION = 'null while the indexer is still counting';

const SCHEMAS = {
    ExecutionStatsResponse: {
        type: 'object',
        description: 'Contract execution figures for one coin.',
        properties: {
            coin: { type: 'string' },
            tip: {
                type: 'object',
                properties: {
                    block: { type: 'integer' },
                    time: { type: 'integer', description: 'Unix time of the tip block' },
                },
                required: ['block', 'time'],
            },
            total: { type: ['integer', 'null'], description: COUNTING_DESCRIPTION },
            recent: {
                type: 'object',
                properties: {
                    h24: { type: 'integer' },
                    d30: { type: 'integer' },
                    newest_time: { type: ['integer', 'null'], description: 'Unix time of the newest non-constructor call' },
                },
                required: ['h24', 'd30', 'newest_time'],
            },
            by_status: {
                type: ['object', 'null'],
                description: COUNTING_DESCRIPTION,
                properties: {
                    valid: { type: 'integer' },
                    reverted: { type: 'integer' },
                    invalid: { type: 'integer' },
                    failed: { type: 'integer' },
                    out_of_resource: { type: 'integer' },
                    other: { type: 'integer' },
                },
                required: ['valid', 'reverted', 'invalid', 'failed', 'out_of_resource', 'other'],
            },
            gas: {
                type: 'object',
                properties: {
                    total: {
                        type: ['string', 'null'], pattern: '^[0-9]+$',
                        description: COUNTING_DESCRIPTION,
                    },
                    largest: {
                        type: ['object', 'null'],
                        properties: {
                            gas_used: { type: 'string', pattern: '^[0-9]+$' },
                            method: { type: ['string', 'null'] },
                            contract_index: { type: 'integer' },
                            contract_name: { type: ['string', 'null'] },
                            action_index: { type: 'integer' },
                        },
                        required: ['gas_used', 'method', 'contract_index', 'contract_name', 'action_index'],
                    },
                },
                required: ['total', 'largest'],
            },
            callers: { type: ['integer', 'null'], description: COUNTING_DESCRIPTION },
            constructor_calls: { type: ['integer', 'null'], description: COUNTING_DESCRIPTION },
            methods: {
                type: ['array', 'null'],
                description: COUNTING_DESCRIPTION,
                maxItems: 20,
                items: {
                    type: 'object',
                    properties: {
                        method: { type: 'string' },
                        count: { type: 'integer' },
                        last_index: { type: 'integer' },
                    },
                    required: ['method', 'count', 'last_index'],
                },
            },
            counting: {
                type: 'array',
                items: { type: 'string' },
                description: 'counter families still being built; their sections are null',
            },
            runtime: { type: 'string', description: 'Server-side render time, present on every JSON response' },
        },
        required: [
            'coin', 'tip', 'total', 'recent', 'by_status', 'gas', 'callers',
            'constructor_calls', 'methods', 'counting',
        ],
    },
};

const ROUTE = [
    '/{COIN}/api/stats/executions',
    'getExecutionStats',
    null,
    'Contracts',
    'Contract execution figures for one coin: all-time calls, calls in the last 24 hours and 30 days, counts by outcome, gas used and the largest call, distinct callers, and the 20 busiest methods with deploy-time constructor runs counted apart. Cached per coin for up to a minute',
    { schema: { $ref: '#/components/schemas/ExecutionStatsResponse' } },
];

module.exports = { ROUTE, SCHEMAS };
