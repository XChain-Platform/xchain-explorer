// @vitest-environment node
// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { rowSchemaFields } from '../helpers/rowSchemaFields.js';

const readJson = (path) => JSON.parse(readFileSync(resolve(process.cwd(), path)));
const openapi = readJson('docs/openapi.json');
const endpoints = readJson('web/src/api/endpoints.json');

describe('rowSchemaFields with the Explorer OpenAPI document', () => {
    it('reads representative token and address row schemas without mutation', () => {
        const before = structuredClone(openapi);

        expect(rowSchemaFields(openapi, endpoints.tokenHistory)).toEqual(
            expect.arrayContaining(['action', 'block_index', 'details', 'timestamp', 'tx_hash'])
        );
        expect(rowSchemaFields(openapi, endpoints.tokenSends)).toEqual(
            expect.arrayContaining(['amount', 'destination', 'source', 'tick'])
        );
        expect(rowSchemaFields(openapi, endpoints.tokenHolders)).toEqual([
            'address', 'amount', 'cursor_address_id', 'cursor_balance_id',
        ]);
        expect(rowSchemaFields(openapi, endpoints.tokenMarkets)).toEqual(
            expect.arrayContaining(['tick1', 'tick1_price'])
        );
        expect(rowSchemaFields(openapi, endpoints.tokenSubtokens)).toEqual(
            expect.arrayContaining(['max_supply', 'supply'])
        );
        expect(rowSchemaFields(openapi, endpoints.addressDispenses)).toEqual(
            expect.arrayContaining(['get_amount', 'get_coin', 'give_tick'])
        );

        for (const [name, template] of Object.entries(endpoints)) {
            if (typeof template !== 'string' || !/^(token|address).+/.test(name)) continue;
            const fields = rowSchemaFields(openapi, template);
            expect(fields === null || fields.length > 0, name).toBe(true);
        }

        expect(openapi).toEqual(before);
    });

    it('names an unmatched template in its error', () => {
        const template = '/{COIN}/api/nope/{QUERY}/address';
        expect(() => rowSchemaFields(openapi, template)).toThrow(template);
    });
});

describe('rowSchemaFields shape rules', () => {
    const schemas = {
        ListResponse: {
            type: 'object',
            properties: { data: { type: 'array', items: { type: 'object' } } }
        },
        Row: { type: 'object', properties: { beta: {}, alpha: {} } },
        Left: { type: 'object', properties: { left: {} } },
        Right: { type: 'object', properties: { right: {} } },
        Combined: {
            allOf: [
                { $ref: '#/components/schemas/Left' },
                { $ref: '#/components/schemas/Right' }
            ]
        }
    };
    const response = (schema) => ({
        get: { responses: { 200: { content: { 'application/json': { schema } } } } }
    });
    const inlineOpenapi = {
        paths: {
            '/generic': response({ $ref: '#/components/schemas/ListResponse' }),
            '/array': response({ type: 'array', items: { type: 'object' } }),
            '/referenced': response({
                type: 'array', items: { $ref: '#/components/schemas/Row' }
            }),
            '/combined': response({
                type: 'array', items: { $ref: '#/components/schemas/Combined' }
            })
        },
        components: { schemas }
    };

    it('returns null for untyped generic and array rows', () => {
        expect(rowSchemaFields(inlineOpenapi, '/generic')).toBeNull();
        expect(rowSchemaFields(inlineOpenapi, '/array')).toBeNull();
    });

    it('reads a referenced array row', () => {
        expect(rowSchemaFields(inlineOpenapi, '/referenced')).toEqual(['alpha', 'beta']);
    });

    it('merges referenced allOf row members', () => {
        expect(rowSchemaFields(inlineOpenapi, '/combined')).toEqual(['left', 'right']);
    });
});
