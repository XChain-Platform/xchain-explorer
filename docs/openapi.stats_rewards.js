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
 * OpenAPI entry for validator reward statistics.
 *
 ********************************************************************/

'use strict';

const ROUTE = [
    '/{COIN}/api/stats/rewards',
    'getRewardStats',
    null,
    'Staking',
    'Validator reward stats for one coin: rewards in the last 24 hours, the last 7 days and all time, the split by reward type with the amount paid, and the reward count for each of the last 100 full UTC days, oldest first. Chains without validator rewards answer zeros; the all-time figures are null while the indexer is still counting',
    { schema: { $ref: '#/components/schemas/RewardStats' } }
];

const SCHEMAS = {
    RewardStats: {
        type: 'object',
        properties: {
            rewards: {
                type: 'integer',
                nullable: true,
                description: 'All-time validator reward count; null while the indexer is still counting'
            },
            rewards_24h: { type: 'integer', description: 'Validator rewards in the last 24 hours' },
            rewards_7d: { type: 'integer', description: 'Validator rewards in the last 7 days' },
            days: { type: 'integer', description: 'Number of full UTC days in daily' },
            by_type: {
                type: 'array',
                nullable: true,
                description: 'All-time rewards and amount paid by reward type; null while the indexer is still counting',
                items: {
                    type: 'object',
                    properties: {
                        reward_type: { type: 'string' },
                        rewards: { type: 'integer' },
                        amount: { type: 'string', description: 'Amount paid as an exact decimal string' }
                    },
                    required: ['reward_type', 'rewards', 'amount']
                }
            },
            daily: {
                type: 'array',
                nullable: true,
                description: 'Always holds `days` full UTC day entries, oldest first; null while the indexer is still counting',
                items: {
                    type: 'object',
                    properties: {
                        day: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'UTC day in YYYY-MM-DD form' },
                        rewards: { type: 'integer' }
                    },
                    required: ['day', 'rewards']
                }
            },
            runtime: { type: 'string', description: 'Server-side render time' },
            counting: {
                type: 'array',
                items: { type: 'string' },
                description: 'Counter families still being built; their sections are null'
            }
        },
        required: ['rewards', 'rewards_24h', 'rewards_7d', 'days', 'by_type', 'daily', 'counting']
    }
};

module.exports = { ROUTE, SCHEMAS };
