// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { createHash } from 'node:crypto';

const OPERATIONS = new Set([
    'delete',
    'get',
    'head',
    'options',
    'patch',
    'post',
    'put',
    'trace'
]);

function isTemplateSegment(segment) {
    return /^\{[^{}]+\}$/.test(segment);
}

function parameterName(segment) {
    return segment.slice(1, -1);
}

function resolveParameter(parameter, openapi, seen = new Set()) {
    if (!parameter?.$ref) {
        return parameter;
    }

    const prefix = '#/components/parameters/';
    if (!parameter.$ref.startsWith(prefix) || seen.has(parameter.$ref)) {
        return null;
    }

    seen.add(parameter.$ref);
    const name = parameter.$ref
        .slice(prefix.length)
        .replaceAll('~1', '/')
        .replaceAll('~0', '~');
    return resolveParameter(openapi.components?.parameters?.[name], openapi, seen);
}

function pathParameters(pathItem, openapi) {
    const parameterLists = [pathItem.parameters];

    for (const [name, operation] of Object.entries(pathItem)) {
        if (OPERATIONS.has(name)) {
            parameterLists.push(operation?.parameters);
        }
    }

    return parameterLists
        .flatMap((parameters) => parameters ?? [])
        .map((parameter) => resolveParameter(parameter, openapi))
        .filter(Boolean);
}

function parameterAllowsLiteral(pathItem, openapi, name, literal) {
    return pathParameters(pathItem, openapi).some((parameter) => (
        parameter.in === 'path'
        && parameter.name === name
        && parameter.schema?.enum?.includes(literal)
    ));
}

export function matchTemplate(template, openapi) {
    const templateSegments = template.split('/');
    const matches = [];

    for (const [key, pathItem] of Object.entries(openapi.paths ?? {})) {
        const keySegments = key.split('/');
        if (keySegments.length !== templateSegments.length) {
            continue;
        }

        let literalPairs = 0;
        let agrees = true;

        for (let index = 0; index < templateSegments.length; index += 1) {
            const templateSegment = templateSegments[index];
            const keySegment = keySegments[index];
            const templateIsParameter = isTemplateSegment(templateSegment);
            const keyIsParameter = isTemplateSegment(keySegment);

            if (templateIsParameter) {
                agrees = keyIsParameter;
            } else if (templateSegment === keySegment) {
                literalPairs += 1;
            } else if (keyIsParameter) {
                agrees = parameterAllowsLiteral(
                    pathItem,
                    openapi,
                    parameterName(keySegment),
                    templateSegment
                );
            } else {
                agrees = false;
            }

            if (!agrees) {
                break;
            }
        }

        if (agrees) {
            matches.push({ key, literalPairs });
        }
    }

    if (matches.length === 0) {
        return null;
    }

    const bestScore = Math.max(...matches.map(({ literalPairs }) => literalPairs));
    const bestMatches = matches.filter(({ literalPairs }) => literalPairs === bestScore);
    return bestMatches.length === 1 ? bestMatches[0].key : null;
}

export function canonicalJson(value) {
    return JSON.stringify(value, (_key, entry) => {
        if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
            return entry;
        }

        return Object.fromEntries(
            Object.keys(entry)
                .sort()
                .map((key) => [key, entry[key]])
        );
    });
}

export function pathEntryHash(openapi, key) {
    if (!Object.hasOwn(openapi.paths ?? {}, key)) {
        throw new Error(`OpenAPI path is absent: ${key}`);
    }

    return createHash('sha256')
        .update(canonicalJson(openapi.paths[key]))
        .digest('hex');
}
