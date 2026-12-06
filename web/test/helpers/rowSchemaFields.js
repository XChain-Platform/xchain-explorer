// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { matchTemplate } from '../../tools/lock-openapi.mjs';

function resolveSchema(openapi, schema) {
    while (schema?.$ref) {
        const name = schema.$ref.split('/').at(-1)
            .replaceAll('~1', '/')
            .replaceAll('~0', '~');
        schema = openapi.components?.schemas?.[name];
    }
    return schema;
}

function schemaProperties(openapi, schema) {
    schema = resolveSchema(openapi, schema);
    return {
        ...schema?.properties,
        ...Object.assign({}, ...(
            schema?.allOf?.map((member) => schemaProperties(openapi, member)) ?? []
        ))
    };
}

export function rowSchemaFields(openapi, template) {
    const key = matchTemplate(template, openapi);
    if (key === null) {
        throw new Error(`OpenAPI template matches no path: ${template}`);
    }

    const response = resolveSchema(
        openapi,
        openapi.paths[key].get.responses['200'].content['application/json'].schema
    );
    const row = response?.type === 'array'
        ? response.items
        : response?.properties?.data?.items;
    const fields = Object.keys(schemaProperties(openapi, row)).sort();
    return fields.length === 0 ? null : fields;
}
