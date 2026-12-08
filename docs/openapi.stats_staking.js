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
 * OpenAPI entry for the validator set and staking totals endpoint.
 *
 ********************************************************************/

'use strict';

const COUNT = { type: 'integer', minimum: 0 };
const INDEX = { type: ['integer', 'null'], minimum: 0 };
const AMOUNT = {
    type: 'string',
    pattern: '^-?[0-9]+\\.[0-9]{8}$',
    description: 'Exact staking amount with 8 decimal places'
};
const QUALITY = {
    type: ['string', 'null'],
    pattern: '^-?[0-9]+\\.[0-9]{4}$',
    description: 'Attestation quality with 4 decimal places; null when no quality bucket exists'
};

const STAKING_WINDOW = {
    type: 'object',
    properties: {
        rows: COUNT,
        amount: AMOUNT
    },
    required: ['rows', 'amount']
};

const STAKING_EVENT = {
    type: 'object',
    properties: {
        block_index: { type: 'integer', minimum: 0 },
        timestamp: { type: 'integer', minimum: 0, description: 'Block time in unix seconds' }
    },
    required: ['block_index', 'timestamp']
};

const STAKING_STAKE_ROWS = {
    type: 'object',
    description: 'Every stakes row, including valid and invalid rows',
    properties: {
        rows: COUNT,
        valid_rows: COUNT,
        invalid_rows: COUNT,
        invalid_by_status: {
            type: 'array',
            description: 'Invalid statuses ordered by row count, largest first',
            items: {
                type: 'object',
                properties: {
                    status: { type: 'string' },
                    rows: COUNT
                },
                required: ['status', 'rows']
            }
        }
    },
    required: ['rows', 'valid_rows', 'invalid_rows', 'invalid_by_status']
};

const STAKING_VALID = {
    type: 'object',
    description: 'Valid stakes, the same population served by the validators list',
    properties: {
        rows: COUNT,
        active_rows: COUNT,
        pending_rows: COUNT,
        deactivated_rows: COUNT,
        signing_keys: COUNT,
        active_signing_keys: COUNT,
        stakers: COUNT,
        active_stake: AMOUNT,
        valid_stake: AMOUNT,
        new_stake_rows: COUNT,
        top_up_rows: COUNT,
        latest_deactivation_block: INDEX,
        newest_stake: {
            oneOf: [{ type: 'null' }, { $ref: '#/components/schemas/StakingEvent' }]
        },
        newest_join: {
            oneOf: [{ type: 'null' }, { $ref: '#/components/schemas/StakingEvent' }]
        },
        last_24h: { $ref: '#/components/schemas/StakingWindow' },
        last_7d: { $ref: '#/components/schemas/StakingWindow' }
    },
    required: [
        'rows', 'active_rows', 'pending_rows', 'deactivated_rows',
        'signing_keys', 'active_signing_keys', 'stakers', 'active_stake',
        'valid_stake', 'new_stake_rows', 'top_up_rows',
        'latest_deactivation_block', 'newest_stake', 'newest_join',
        'last_24h', 'last_7d'
    ]
};

const STAKING_ATTESTATIONS = {
    type: 'object',
    description: 'ATTEST validator and outcome counters',
    properties: {
        validators: COUNT,
        fulfilled: COUNT,
        missed: COUNT,
        slashed: COUNT,
        last_updated_block: INDEX,
        quality_min: QUALITY,
        quality_max: QUALITY
    },
    required: [
        'validators', 'fulfilled', 'missed', 'slashed',
        'last_updated_block', 'quality_min', 'quality_max'
    ]
};

const STAKING_UNSTAKES = {
    type: 'object',
    description: 'capability UNSTAKE rows by outcome: completed, still cooling down, invalid, other',
    properties: {
        rows: COUNT,
        completed_rows: COUNT,
        cooling_rows: COUNT,
        invalid_rows: COUNT,
        other_rows: COUNT,
        completed_amount: AMOUNT,
        cooling_amount: AMOUNT,
        next_release_block: INDEX,
        latest_release_block: INDEX
    },
    required: [
        'rows', 'completed_rows', 'cooling_rows', 'invalid_rows', 'other_rows',
        'completed_amount', 'cooling_amount', 'next_release_block', 'latest_release_block'
    ]
};

const STAKING_SERIES = {
    type: 'object',
    description: 'stake and unstake rows of any status per UTC month, the 12 months ending with the current one',
    properties: {
        months: {
            type: 'array',
            minItems: 12,
            maxItems: 12,
            items: {
                type: 'object',
                properties: {
                    month: { type: 'string', pattern: '^[0-9]{4}-[0-9]{2}$' },
                    start_time: { type: 'integer', minimum: 0 },
                    stakes: COUNT,
                    unstakes: COUNT
                },
                required: ['month', 'start_time', 'stakes', 'unstakes']
            }
        }
    },
    required: ['months']
};

const HUB_STATUS_COUNTS = {
    type: 'object',
    properties: {
        active: COUNT,
        peered: COUNT,
        unregistered: COUNT,
        other: COUNT
    },
    required: ['active', 'peered', 'unregistered', 'other']
};

const STAKING_HUB_STATUS = {
    type: 'object',
    properties: {
        rows: { $ref: '#/components/schemas/HubStatusCounts' },
        active_rows: { $ref: '#/components/schemas/HubStatusCounts' }
    },
    required: ['rows', 'active_rows']
};

const STAKING_CAPABILITIES = {
    type: 'object',
    properties: {
        keys: COUNT,
        rows: COUNT,
        qualified_rows: COUNT,
        keys_all_qualified: COUNT,
        keys_none_qualified: COUNT,
        by_capability: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    capability: { type: 'string' },
                    keys: COUNT,
                    qualified_keys: COUNT
                },
                required: ['capability', 'keys', 'qualified_keys']
            }
        }
    },
    required: [
        'keys', 'rows', 'qualified_rows', 'keys_all_qualified',
        'keys_none_qualified', 'by_capability'
    ]
};

const STAKING_SUMMARY_RESPONSE = {
    type: 'object',
    properties: {
        tip: { type: 'integer', minimum: 0, description: 'Indexer tip block' },
        stake_rows: {
            description: 'Every stakes row by validity; null while the indexer is still counting',
            oneOf: [{ type: 'null' }, { $ref: '#/components/schemas/StakingStakeRows' }]
        },
        valid: {
            description: 'The valid validator set; null while the indexer is still counting',
            oneOf: [{ type: 'null' }, { $ref: '#/components/schemas/StakingValid' }]
        },
        attestations: {
            description: 'ATTEST counters; null while the indexer is still counting',
            oneOf: [{ type: 'null' }, { $ref: '#/components/schemas/StakingAttestations' }]
        },
        unstakes: {
            description: 'capability UNSTAKE rows by outcome: completed, still cooling down, invalid, other; null while the indexer is still counting',
            oneOf: [{ type: 'null' }, { $ref: '#/components/schemas/StakingUnstakes' }]
        },
        series: {
            description: 'stake and unstake rows of any status per UTC month, the 12 months ending with the current one; null while the indexer is still counting',
            oneOf: [{ type: 'null' }, { $ref: '#/components/schemas/StakingSeries' }]
        },
        hub_status: {
            description: 'Valid stake rows by the hub status of their signing key',
            oneOf: [{ type: 'null' }, { $ref: '#/components/schemas/StakingHubStatus' }]
        },
        capabilities: {
            description: "The hub's capability rows, one per key and capability",
            oneOf: [{ type: 'null' }, { $ref: '#/components/schemas/StakingCapabilities' }]
        },
        runtime: {
            type: 'string',
            description: 'Server-side render time, present on every JSON response'
        },
        counting: {
            type: 'array',
            items: { type: 'string' },
            description: 'Counter families still being built; their sections are null'
        }
    },
    required: [
        'tip', 'stake_rows', 'valid', 'attestations', 'unstakes', 'series', 'hub_status',
        'capabilities', 'runtime', 'counting'
    ]
};

const ROUTE = [
    '/{COIN}/api/stats/staking',
    'getStakingSummary',
    'Validator set and staking totals in one object: every stakes row by status, the valid set (active, pending and deactivated against the indexer tip, signing keys, stakers, active and valid stake, new stakes against top-ups, newest stake and join, 24 h and 7 d windows), ATTEST counters, valid stake rows by hub status, and hub capabilities. Stake counts say which population they count: stake_rows is every row, valid is the /validators set',
    'Staking',
    'Validator set and staking totals for one coin',
    { schema: { $ref: '#/components/schemas/StakingSummaryResponse' } }
];

const SCHEMAS = {
    StakingWindow: STAKING_WINDOW,
    StakingEvent: STAKING_EVENT,
    StakingStakeRows: STAKING_STAKE_ROWS,
    StakingValid: STAKING_VALID,
    StakingAttestations: STAKING_ATTESTATIONS,
    StakingUnstakes: STAKING_UNSTAKES,
    StakingSeries: STAKING_SERIES,
    HubStatusCounts: HUB_STATUS_COUNTS,
    StakingHubStatus: STAKING_HUB_STATUS,
    StakingCapabilities: STAKING_CAPABILITIES,
    StakingSummaryResponse: STAKING_SUMMARY_RESPONSE
};

module.exports = { ROUTE, SCHEMAS };
