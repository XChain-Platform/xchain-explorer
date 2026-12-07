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
 * OpenAPI entry for the bounded block statistics read.
 *
 ********************************************************************/

'use strict';

const ROUTE = [
    '/{COIN}/api/stats/blocks',
    'getBlockStats',
    null,
    'Core',
    'Average block time over the newest 100 blocks of one coin, with the tip and the block window it was measured over. Testnet block times can run ahead of the clock and out of order, so the average is null when the window has no positive time span',
    { schema: { $ref: '#/components/schemas/BlockStatsResponse' } }
];

const SCHEMAS = {
    BlockStatsResponse: {
        type: 'object',
        properties: {
            coin: { type: 'string' },
            tip: {
                type: 'object',
                properties: {
                    block: { type: 'integer' },
                    time: { type: 'integer' }
                },
                required: ['block', 'time']
            },
            window: {
                type: 'object',
                properties: {
                    blocks: { type: 'integer' },
                    from_block: { type: 'integer' },
                    to_block: { type: 'integer' },
                    from_time: { type: 'integer' },
                    to_time: { type: 'integer' }
                },
                required: ['blocks', 'from_block', 'to_block', 'from_time', 'to_time']
            },
            avg_block_seconds: { type: ['number', 'null'] },
            runtime: {
                type: 'string',
                description: 'Server-side render time, present on every JSON response'
            }
        },
        required: ['coin', 'tip', 'window', 'avg_block_seconds']
    }
};

module.exports = { ROUTE, SCHEMAS };
