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

const ROUTE = ['/{COIN}/api/stats/addresses', 'getAddressStats', null, 'Network', 'Address activity for one coin. Used addresses are the distinct addresses that sent at least one action; holders that never sent are not counted. Gives the used count, how many of them sent an action in the last 24 hours, 7, 30 and 90 days (measured back from the tip block time), the first and last action times, the count of ADDRESS registrations, and the 6 newest senders by first action. Cached per coin for up to a minute', { schema: { $ref: '#/components/schemas/AddressStatsResponse' } }];

const SCHEMAS = {
    AddressStatsNewest: {
        type: 'object',
        properties: {
            rank:         { type: 'integer', minimum: 1 },
            address:      { type: 'string' },
            first_action: { type: ['string', 'null'] },
            first_block:  { type: 'integer' },
            first_time:   { type: ['integer', 'null'] },
            actions:      { type: 'integer', minimum: 0 },
        },
        required: ['rank', 'address', 'first_action', 'first_block', 'first_time', 'actions'],
    },
    AddressStatsResponse: {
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
            used_total:        { type: ['integer', 'null'], minimum: 0, description: 'null while the indexer is still counting' },
            registered_total:  { type: ['integer', 'null'], minimum: 0, description: 'null while the indexer is still counting' },
            first_action_time: { type: ['integer', 'null'], description: 'null while the indexer is still counting' },
            last_action_time:  { type: ['integer', 'null'] },
            active: {
                type: ['object', 'null'],
                description: 'null while the indexer is still counting',
                properties: {
                    h24: { type: 'integer', minimum: 0 },
                    d7:  { type: 'integer', minimum: 0 },
                    d30: { type: 'integer', minimum: 0 },
                    d90: { type: 'integer', minimum: 0 },
                },
                required: ['h24', 'd7', 'd30', 'd90'],
            },
            newest: {
                type: ['array', 'null'],
                maxItems: 6,
                items: { $ref: '#/components/schemas/AddressStatsNewest' },
                description: 'null while the indexer is still counting',
            },
            runtime: { type: 'string', description: 'Server-side render time, present on every JSON response' },
            counting: {
                type: 'array',
                items: { type: 'string' },
                description: 'counter families still being built; their sections are null',
            },
        },
        required: ['coin', 'tip', 'used_total', 'registered_total', 'first_action_time', 'last_action_time', 'active', 'newest', 'counting'],
    },
};

module.exports = { ROUTE, SCHEMAS };
