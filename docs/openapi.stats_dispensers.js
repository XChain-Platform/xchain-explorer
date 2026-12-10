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
 * OpenAPI route and component schemas for dispenser landing statistics.
 *
 ********************************************************************/

'use strict';

const ROUTE = ['/{COIN}/api/stats/dispensers', 'getDispenserStats', null, 'Dispensers',
    'Dispenser landing stats for one coin: status counts, dispense activity per week, the 30-day expiry runway, leaderboards (trending in three windows, new, expiring soon, nearly sold out) and four records. At most 10 statements whatever the row count; cached per coin for up to a minute',
    { schema: { $ref: '#/components/schemas/DispenserStatsResponse' } }];

const SCHEMAS = {
    DispenserStatsRow: {
        type: 'object',
        description: 'One dispenser used by a leaderboard or record.',
        properties: {
            action_index: { type: 'string', pattern: '^[0-9]+(\\.[0-9]+)?$' },
            address: { type: ['string', 'null'] },
            give_tick: { type: ['string', 'null'] },
            give_coin: { type: ['string', 'null'] },
            give_amount: { type: ['string', 'null'], pattern: '^[0-9]+(\\.[0-9]+)?$' },
            give_ownership: { type: 'boolean' },
            give_escrow: { type: ['string', 'null'], pattern: '^[0-9]+(\\.[0-9]+)?$' },
            escrow_remaining: { type: ['string', 'null'], pattern: '^[0-9]+(\\.[0-9]+)?$' },
            get_tick: { type: ['string', 'null'] },
            get_coin: { type: ['string', 'null'] },
            get_amount: { type: ['string', 'null'], pattern: '^[0-9]+(\\.[0-9]+)?$' },
            fiat: { type: ['string', 'null'] },
            fiat_amount: { type: ['string', 'null'], pattern: '^[0-9]+(\\.[0-9]+)?$' },
            status: { type: 'string' },
            expiration: { type: ['integer', 'null'], description: 'Expiration time in unix seconds, or null when none is set' },
            created_time: { type: ['integer', 'null'], description: 'Creation block time in unix seconds' },
            valid: { type: 'integer', minimum: 0 },
            tries: { type: 'integer', minimum: 0 },
            valid_24h: { type: 'integer', minimum: 0 },
            valid_7d: { type: 'integer', minimum: 0 },
            last_dispense_time: { type: ['integer', 'null'], description: 'Last valid dispense time in unix seconds' },
        },
        required: ['action_index', 'address', 'give_tick', 'give_coin', 'give_amount',
            'give_ownership', 'give_escrow', 'escrow_remaining', 'get_tick', 'get_coin',
            'get_amount', 'fiat', 'fiat_amount', 'status', 'expiration', 'created_time',
            'valid', 'tries', 'valid_24h', 'valid_7d', 'last_dispense_time'],
    },
    DispenserStatsResponse: {
        type: 'object',
        description: 'Dispenser counts, activity, expiry runway, leaderboards and records for one coin.',
        properties: {
            coin: { type: 'string' },
            now: { type: 'integer', description: 'Server time in unix seconds used for rolling windows' },
            dispensers: {
                type: 'object',
                properties: {
                    total: { type: ['integer', 'null'], minimum: 0,
                        description: 'Total dispensers; null while the indexer is still counting' },
                    new_24h: { type: 'integer', minimum: 0 },
                    new_7d: { type: 'integer', minimum: 0 },
                    by_status: {
                        type: ['object', 'null'],
                        description: 'Counts by current status; null while the indexer is still counting',
                        properties: {
                            open: { type: 'integer', minimum: 0 },
                            cancelling: { type: 'integer', minimum: 0 },
                            empty: { type: 'integer', minimum: 0 },
                            max_dispenses_reached: { type: 'integer', minimum: 0 },
                            expired: { type: 'integer', minimum: 0 },
                            cancelled: { type: 'integer', minimum: 0 },
                            invalid: { type: 'integer', minimum: 0 },
                            unknown: { type: 'integer', minimum: 0 },
                        },
                        required: ['open', 'cancelling', 'empty', 'max_dispenses_reached',
                            'expired', 'cancelled', 'invalid', 'unknown'],
                    },
                },
                required: ['total', 'new_24h', 'new_7d', 'by_status'],
            },
            dispenses: {
                type: 'object',
                properties: {
                    total: { type: ['integer', 'null'], minimum: 0,
                        description: 'All dispense attempts; null while the indexer is still counting' },
                    valid: { type: ['integer', 'null'], minimum: 0,
                        description: 'Valid dispenses; null while the indexer is still counting' },
                    failed: { type: ['integer', 'null'], minimum: 0,
                        description: 'Failed dispense attempts; null while the indexer is still counting' },
                    total_24h: { type: 'integer', minimum: 0 },
                    valid_24h: { type: 'integer', minimum: 0 },
                    total_7d: { type: 'integer', minimum: 0 },
                    valid_7d: { type: 'integer', minimum: 0 },
                    last_time: { type: ['integer', 'null'], description: 'Last dispense block time in unix seconds' },
                    weeks_from: { type: 'integer', description: 'Start of the weekly history in unix seconds' },
                    weekly: {
                        type: ['array', 'null'],
                        description: 'Weekly dispense totals; null while the indexer is still counting',
                        items: {
                            type: 'object',
                            properties: {
                                t: { type: 'integer', description: 'UTC week start in unix seconds' },
                                valid: { type: 'integer', minimum: 0 },
                                failed: { type: 'integer', minimum: 0 },
                            },
                            required: ['t', 'valid', 'failed'],
                        },
                    },
                },
                required: ['total', 'valid', 'failed', 'total_24h', 'valid_24h', 'total_7d',
                    'valid_7d', 'last_time', 'weeks_from', 'weekly'],
            },
            runway: {
                type: ['object', 'null'],
                description: 'Upcoming dispenser expirations; null while the indexer is still counting',
                properties: {
                    within_7d: { type: 'integer', minimum: 0 },
                    next_30d: { type: 'integer', minimum: 0 },
                    days: {
                        type: 'array',
                        items: {
                            type: 'object',
                            properties: {
                                t: { type: 'integer', description: 'UTC day start in unix seconds' },
                                count: { type: 'integer', minimum: 0 },
                            },
                            required: ['t', 'count'],
                        },
                    },
                },
                required: ['within_7d', 'next_30d', 'days'],
            },
            leaderboard: {
                type: 'object',
                properties: {
                    trending: {
                        type: 'object',
                        properties: {
                            '24h': { type: 'array', maxItems: 5,
                                items: { $ref: '#/components/schemas/DispenserStatsRow' } },
                            '7d': { type: 'array', maxItems: 5,
                                items: { $ref: '#/components/schemas/DispenserStatsRow' } },
                            all: { type: ['array', 'null'], maxItems: 5,
                                description: 'All-time leaders; null while the indexer is still counting',
                                items: { $ref: '#/components/schemas/DispenserStatsRow' } },
                        },
                        required: ['24h', '7d', 'all'],
                    },
                    new: {
                        type: 'object',
                        properties: {
                            '24h': { type: 'array', maxItems: 5,
                                items: { $ref: '#/components/schemas/DispenserStatsRow' } },
                            '7d': { type: 'array', maxItems: 5,
                                items: { $ref: '#/components/schemas/DispenserStatsRow' } },
                            all: { type: ['array', 'null'], maxItems: 5,
                                description: 'Newest dispensers; null while the indexer is still counting',
                                items: { $ref: '#/components/schemas/DispenserStatsRow' } },
                        },
                        required: ['24h', '7d', 'all'],
                    },
                    expiring_soon: { type: ['array', 'null'], maxItems: 5,
                        description: 'Next dispensers to expire; null while the indexer is still counting',
                        items: { $ref: '#/components/schemas/DispenserStatsRow' } },
                    nearly_sold_out: { type: ['array', 'null'], maxItems: 5,
                        description: 'Open dispensers with the least proportional escrow; null while the indexer is still counting',
                        items: { $ref: '#/components/schemas/DispenserStatsRow' } },
                },
                required: ['trending', 'new', 'expiring_soon', 'nearly_sold_out'],
            },
            records: {
                type: 'object',
                properties: {
                    biggest_stock: {
                        description: 'Largest stock record; null while the indexer is still counting or when no row qualifies',
                        anyOf: [{ $ref: '#/components/schemas/DispenserStatsRow' }, { type: 'null' }],
                    },
                    cheapest_lot: {
                        description: 'Cheapest native-coin lot; null while the indexer is still counting or when no row qualifies',
                        anyOf: [{ $ref: '#/components/schemas/DispenserStatsRow' }, { type: 'null' }],
                    },
                    most_attempted: {
                        description: 'Most attempted dispenser; null while the indexer is still counting or when no row qualifies',
                        anyOf: [{ $ref: '#/components/schemas/DispenserStatsRow' }, { type: 'null' }],
                    },
                    top_buyer: {
                        type: ['object', 'null'],
                        description: 'Buyer with the most valid dispenses; null while the indexer is still counting or when no row qualifies',
                        properties: {
                            address: { type: 'string' },
                            valid_dispenses: { type: 'integer', minimum: 0 },
                        },
                        required: ['address', 'valid_dispenses'],
                    },
                },
                required: ['biggest_stock', 'cheapest_lot', 'most_attempted', 'top_buyer'],
            },
            runtime: { type: 'string', description: 'Server-side render time, present on every JSON response' },
            counting: { type: 'array', items: { type: 'string' },
                description: 'Counter families still being built; their sections are null' },
        },
        required: ['coin', 'now', 'dispensers', 'dispenses', 'runway', 'leaderboard', 'records', 'counting'],
    },
};

module.exports = { ROUTE, SCHEMAS };
