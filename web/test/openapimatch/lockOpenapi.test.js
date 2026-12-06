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
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

import {
    canonicalJson,
    matchTemplate,
    pathEntryHash
} from '../../tools/lock-openapi.mjs';

const explorerRoot = fileURLToPath(new URL('../../../', import.meta.url));
const openapi = JSON.parse(readFileSync(`${explorerRoot}/docs/openapi.json`, 'utf8'));

function reverseObjectKeys(value) {
    if (Array.isArray(value)) {
        return value.map(reverseObjectKeys);
    }
    if (value === null || typeof value !== 'object') {
        return value;
    }

    return Object.fromEntries(
        Object.entries(value)
            .reverse()
            .map(([key, entry]) => [key, reverseObjectKeys(entry)])
    );
}

describe('matchTemplate', () => {
    test.each([
        ['/{COIN}/api/token/{tick}', '/{COIN}/api/token/{QUERY}'],
        ['/{COIN}/api/transaction/{hash}/tx_hash', '/{COIN}/api/transaction/{QUERY}/{TYPE}'],
        ['/{COIN}/api/history/{tick}/token', '/{COIN}/api/history/{QUERY}/{TYPE}'],
        ['/{COIN}/api/file/{index}/raw', '/{COIN}/api/file/{ACTION_INDEX}/raw'],
        ['/{COIN}/api/markets/{tick}', '/{COIN}/api/markets/{TICK1}'],
        ['/{COIN}/api/network', '/{COIN}/api/network']
    ])('matches %s to %s', (template, key) => {
        expect(matchTemplate(template, openapi)).toBe(key);
    });

    test.each([
        '/{COIN}/api/transaction/{hash}/bogus',
        '/{COIN}/api/nope',
        '/{COIN}/api/token/{tick}/{x}/{y}'
    ])('does not match %s', (template) => {
        expect(matchTemplate(template, openapi)).toBeNull();
    });

    test('prefers the match with the most literal pairs', () => {
        const document = {
            paths: {
                '/api/{kind}': {
                    parameters: [{
                        name: 'kind',
                        in: 'path',
                        schema: { enum: ['fixed'] }
                    }]
                },
                '/api/fixed': {}
            }
        };

        expect(matchTemplate('/api/fixed', document)).toBe('/api/fixed');
    });

    test('returns null when the best score is ambiguous', () => {
        const document = {
            paths: {
                '/api/{first}': {},
                '/api/{second}': {}
            }
        };

        expect(matchTemplate('/api/{value}', document)).toBeNull();
    });

    test('resolves referenced path parameters from path items and operations', () => {
        const document = {
            paths: {
                '/api/{kind}/{scope}': {
                    parameters: [{ $ref: '#/components/parameters/kind' }],
                    get: {
                        parameters: [{ $ref: '#/components/parameters/scope' }]
                    }
                }
            },
            components: {
                parameters: {
                    kind: {
                        name: 'kind',
                        in: 'path',
                        schema: { enum: ['fixed'] }
                    },
                    scope: {
                        name: 'scope',
                        in: 'path',
                        schema: { enum: ['detail'] }
                    }
                }
            }
        };

        expect(matchTemplate('/api/fixed/detail', document))
            .toBe('/api/{kind}/{scope}');
    });

    test('does not match a template parameter to a literal key segment', () => {
        const document = { paths: { '/api/fixed': {} } };

        expect(matchTemplate('/api/{value}', document)).toBeNull();
    });
});

describe('canonicalJson', () => {
    test('sorts object keys at every depth and preserves array order', () => {
        expect(canonicalJson({ z: { b: 2, a: 1 }, a: [{ d: 4, c: 3 }, 2, 1] }))
            .toBe('{"a":[{"c":3,"d":4},2,1],"z":{"a":1,"b":2}}');
    });
});

describe('pathEntryHash', () => {
    const key = '/{COIN}/api/transaction/{QUERY}/{TYPE}';

    test('returns a stable lowercase SHA-256 hash across object key order', () => {
        const hash = pathEntryHash(openapi, key);
        const reversed = reverseObjectKeys(openapi);

        expect(hash).toMatch(/^[0-9a-f]{64}$/);
        expect(pathEntryHash(reversed, key)).toBe(hash);
    });

    test('changes when a nested description in the path entry changes', () => {
        const changed = structuredClone(openapi);
        changed.paths[key].get.parameters[1].description += ' changed';

        expect(pathEntryHash(changed, key)).not.toBe(pathEntryHash(openapi, key));
    });

    test('does not change when another path entry changes', () => {
        const changed = structuredClone(openapi);
        changed.paths['/{COIN}/api/token/{QUERY}'].get.summary += ' changed';

        expect(pathEntryHash(changed, key)).toBe(pathEntryHash(openapi, key));
    });

    test('throws when the path is absent', () => {
        expect(() => pathEntryHash(openapi, '/missing')).toThrow(/absent/);
    });
});
