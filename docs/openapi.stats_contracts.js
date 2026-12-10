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

const ROUTE = ['/{COIN}/api/stats/contracts', 'getContractStats', null, 'Contracts',
    'Contract figures for one coin: deployments in total, valid and by status, distinct deployers and code hashes, deployments in the last 7 and 30 days (measured back from the tip block time), deployments with a cooldown or with owner withdraw, contract stake rows, the 5 newest deployments, the 5 most called contracts (every EXECUTE whatever its status, the deploy-time constructor run excluded), calls in the last 30 days, and the code hashes deployed more than once. Every deployment counts whatever its status, except the valid total. Cached per coin for up to a minute',
    { schema: { $ref: '#/components/schemas/ContractStatsResponse' } }];

const SCHEMAS = {
    ContractStatsNewest: {
        type: 'object',
        properties: {
            rank:           { type: 'integer' },
            contract_index: { type: 'integer' },
            name:           { type: ['string', 'null'] },
            version:        { type: ['string', 'null'] },
            source:         { type: ['string', 'null'] },
            block_index:    { type: 'integer' },
            block_time:     { type: ['integer', 'null'] },
            status:         { type: ['string', 'null'] },
        },
        required: ['rank', 'contract_index', 'name', 'version', 'source', 'block_index', 'block_time', 'status'],
    },
    ContractStatsUsed: {
        type: 'object',
        properties: {
            rank:           { type: 'integer' },
            contract_index: { type: 'integer' },
            name:           { type: ['string', 'null'] },
            calls:          { type: 'integer' },
            callers:        { type: 'integer' },
            last_block:     { type: 'integer' },
            last_time:      { type: ['integer', 'null'] },
        },
        required: ['rank', 'contract_index', 'name', 'calls', 'callers', 'last_block', 'last_time'],
    },
    ContractStatsTemplate: {
        type: 'object',
        properties: {
            rank:            { type: 'integer' },
            code_hash:       { type: 'string', pattern: '^[0-9a-f]{64}$' },
            name:            { type: ['string', 'null'] },
            deploys:         { type: 'integer' },
            cooldown_blocks: { type: ['integer', 'null'] },
        },
        required: ['rank', 'code_hash', 'name', 'deploys', 'cooldown_blocks'],
    },
    ContractStatsResponse: {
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
            window: {
                type: 'object',
                properties: {
                    days:      { type: 'integer' },
                    from_time: { type: 'integer' },
                    to_time:   { type: 'integer' },
                },
                required: ['days', 'from_time', 'to_time'],
            },
            contracts_total: { type: ['integer', 'null'], description: 'null while the indexer is still counting' },
            valid_total:     { type: ['integer', 'null'], description: 'null while the indexer is still counting' },
            by_status: {
                type: ['array', 'null'],
                items: {
                    type: 'object',
                    properties: {
                        status: { type: 'string' },
                        count:  { type: 'integer' },
                    },
                    required: ['status', 'count'],
                },
                description: 'null while the indexer is still counting',
            },
            deployers:   { type: ['integer', 'null'], description: 'null while the indexer is still counting' },
            code_hashes: { type: ['integer', 'null'], description: 'null while the indexer is still counting' },
            deploys: {
                type: 'object',
                properties: {
                    d7:          { type: 'integer' },
                    d30:         { type: 'integer' },
                    newest_time: { type: ['integer', 'null'] },
                },
                required: ['d7', 'd30', 'newest_time'],
            },
            features: {
                type: ['object', 'null'],
                properties: {
                    cooldown:       { type: 'integer' },
                    owner_withdraw: { type: 'integer' },
                    stake_rows:     { type: 'integer' },
                },
                required: ['cooldown', 'owner_withdraw', 'stake_rows'],
                description: 'null while the indexer is still counting',
            },
            newest: {
                type: 'array', maxItems: 5,
                items: { $ref: '#/components/schemas/ContractStatsNewest' },
            },
            most_used: {
                type: ['array', 'null'], maxItems: 5,
                items: { $ref: '#/components/schemas/ContractStatsUsed' },
                description: 'null while the indexer is still counting',
            },
            recent_calls: {
                type: 'object',
                properties: {
                    calls:     { type: 'integer' },
                    contracts: { type: 'integer' },
                    top: {
                        type: ['object', 'null'],
                        properties: {
                            contract_index: { type: 'integer' },
                            name:           { type: ['string', 'null'] },
                            calls:          { type: 'integer' },
                        },
                        required: ['contract_index', 'name', 'calls'],
                    },
                },
                required: ['calls', 'contracts', 'top'],
            },
            templates: {
                type: ['array', 'null'], maxItems: 10,
                items: { $ref: '#/components/schemas/ContractStatsTemplate' },
                description: 'null while the indexer is still counting',
            },
            runtime: { type: 'string', description: 'Server-side render time, present on every JSON response' },
            counting: {
                type: 'array', items: { type: 'string' },
                description: 'counter families still being built; their sections are null',
            },
        },
        required: ['coin', 'tip', 'window', 'contracts_total', 'valid_total', 'by_status', 'deployers', 'code_hashes', 'deploys', 'features', 'newest', 'most_used', 'recent_calls', 'templates', 'counting'],
    },
};

module.exports = { ROUTE, SCHEMAS };
