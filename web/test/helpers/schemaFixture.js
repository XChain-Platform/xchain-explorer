// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import endpoints from '../../src/api/endpoints.json';
import openapiLock from '../../openapi.lock.json';
import openapi from '../../../docs/openapi.json';
import { fakeAddress } from './fakeAddress.js';

function pointer(ref) {
    if (!ref.startsWith('#/')) throw new RangeError(`Unsupported schema reference: ${ref}`);
    return ref.slice(2).split('/').reduce((value, part) => (
        value?.[part.replaceAll('~1', '/').replaceAll('~0', '~')]
    ), openapi);
}

function schemaType(schema) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    return types.find((type) => type && type !== 'null') ?? null;
}

function stringFixture(schema, name) {
    if (schema.enum?.length) return schema.enum[0];
    if (schema.format === 'date-time') return '2026-01-01T00:00:00Z';
    if (schema.pattern?.includes('[0-9]') || /(?:index|timestamp|height|total)$/i.test(name)) {
        return '1';
    }
    if (/address|^(?:source|destination)$/i.test(name)) return fakeAddress(name);
    if (/(?:hash|root)$/i.test(name)) return '0123456789abcdef';
    if (/tick/i.test(name)) return 'XCHAIN';
    return `${name || 'value'} fixture`;
}

function fixtureFor(schema, name = 'value', seen = new Set()) {
    if (!schema) return null;
    if (schema.example !== undefined) return schema.example;
    if (schema.default !== undefined) return schema.default;
    if (schema.const !== undefined) return schema.const;
    if (schema.$ref) {
        if (seen.has(schema.$ref)) return null;
        return fixtureFor(pointer(schema.$ref), name, new Set([...seen, schema.$ref]));
    }
    if (schema.allOf) {
        return Object.assign({}, ...schema.allOf.map((item) => fixtureFor(item, name, seen)));
    }
    if (schema.oneOf || schema.anyOf) {
        const choices = schema.oneOf ?? schema.anyOf;
        const choice = choices.find((candidate) => schemaType(candidate) !== 'null') ?? choices[0];
        return fixtureFor(choice, name, seen);
    }

    const type = schemaType(schema);
    if (type === 'object' || schema.properties) {
        return Object.fromEntries(Object.entries(schema.properties ?? {}).map(([key, value]) => (
            [key, fixtureFor(value, key, seen)]
        )));
    }
    if (type === 'array') return [fixtureFor(schema.items ?? {}, name, seen)];
    if (type === 'integer' || type === 'number') return schema.minimum ?? 1;
    if (type === 'boolean') return true;
    if (type === 'string') return stringFixture(schema, name);
    return null;
}

function responseSchema(endpoint) {
    if (!Object.hasOwn(endpoints, endpoint) || endpoint === 'exceptions') {
        throw new RangeError(`Unknown endpoint: ${endpoint}`);
    }
    const path = openapiLock.templates[endpoint];
    const pathItem = openapi.paths[path];
    const operation = pathItem?.get ?? pathItem?.post;
    const schema = operation?.responses?.['200']?.content?.['application/json']?.schema;
    if (!schema) throw new RangeError(`Endpoint has no JSON 200 response schema: ${endpoint}`);
    return schema;
}

export function schemaFixture(endpoint, overrides = {}) {
    const fixture = fixtureFor(responseSchema(endpoint), endpoint);
    if (fixture && typeof fixture === 'object' && !Array.isArray(fixture)) {
        return { ...fixture, ...overrides };
    }
    return fixture;
}
