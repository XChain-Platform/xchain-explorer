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
 * OpenAPI route, parameters and schemas for the dispensers that take
 * payments at one address.
 *
 ********************************************************************/

'use strict';

const ADDRESS = { name: 'address', in: 'query', schema: { type: 'string' },
    description: 'Only dispensers that take payments at this address; one the address merely created is left out. '
        + 'A malformed address answers 400 INVALID_ADDRESS' };

const PAID_AT_PARAMETERS = [
    ADDRESS,
    { name: 'accepts', in: 'query', schema: { type: 'string', maxLength: 250 },
        description: 'With ?address=, only dispensers that take exactly this: `coin` in small letters for the coin of the chain, '
            + 'else the name of a token in any spelling (a token itself named coin is reached as COIN). '
            + 'A name no dispenser here takes answers an empty list; a malformed one 400 INVALID_ACCEPTS' },
    { name: 'sells', in: 'query', schema: { type: 'string', maxLength: 250 },
        description: 'With ?address=, only dispensers that sell a token whose name begins with this, in upper or lower case. '
            + 'A malformed value answers 400 INVALID_SELLS' },
    { name: 'order', in: 'query', schema: { type: 'string', enum: ['oldest', 'newest', 'price', 'left'] },
        description: 'With ?address=: `oldest` is the order in which the chain serves a payment; `price` puts the smallest payment '
            + 'per purchase first and prices in another currency last, and needs accepts; `left` puts the most purchases left first '
            + 'and needs open=1. Equal ones are listed oldest first. Page by `page`; not combinable with sortorder, before or after. '
            + 'Any other use answers 400 INVALID_ORDER' },
];

const ROUTE = ['/{COIN}/api/dispensers/accepted', 'getDispensersAccepted', null, 'Dispensers',
    'The coin and the tokens that the open dispensers at one address take as payment',
    { query: [{ ...ADDRESS, required: true }],
        schema: { $ref: '#/components/schemas/DispensersAcceptedResponse' } }];

const SCHEMAS = {
    DispensersAcceptedResponse: {
        type: 'object',
        description: 'What the open dispensers that take payments at one address accept.',
        properties: {
            data: {
                type: 'array', maxItems: 1000,
                description: 'The coin first, then the tokens by number of dispensers and by name; at most 1000 entries',
                items: {
                    type: 'object',
                    properties: {
                        tick: { type: ['string', 'null'], description: 'The token, or null for the coin of the chain' },
                        decimals: { type: ['integer', 'null'], minimum: 0, description: 'Decimal places, or null when unknown' },
                        dispensers: { type: 'integer', minimum: 1, description: 'Open dispensers that take it at this address' },
                    },
                    required: ['tick', 'decimals', 'dispensers'],
                },
            },
            total: { type: 'integer', minimum: 0, description: 'How many different ones are accepted, the coin included' },
            sells: { type: 'integer', minimum: 0, description: 'How many different tokens these dispensers sell' },
            runtime: { type: 'string', description: 'Amount of time to execute and return the data' },
        },
        required: ['data', 'total', 'sells'],
    },
};

module.exports = { PAID_AT_PARAMETERS, ROUTE, SCHEMAS };
