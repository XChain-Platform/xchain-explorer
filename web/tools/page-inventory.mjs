// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { resolveLocation } from '../src/shell/legacy.js';

const toolFile = fileURLToPath(import.meta.url);
const explorerRoot = resolve(dirname(toolFile), '../..');
const require = createRequire(import.meta.url);
const legacyRoutes = require(resolve(explorerRoot, 'src/explorer/routes/static_and_html.js'));
const dataMenuSource = readFileSync(resolve(explorerRoot, 'web/src/shell/dataMenu.js'), 'utf8');
const endpoints = JSON.parse(readFileSync(
    resolve(explorerRoot, 'web/src/api/endpoints.json'),
    'utf8',
));

export const PAGE_TYPES = Object.freeze([
    'core', 'redirect', 'special', 'static', 'composed', 'list', 'detail',
]);

const CORE_PATHS = new Set([
    '/search',
    '/{COIN}/search',
    '/{COIN}/token/{QUERY}',
    '/{COIN}/address/{QUERY}',
    '/{COIN}/action/{QUERY}',
]);
const REDIRECT_PATHS = new Set([
    '/',
    '/{COIN}',
    '/{COIN}/transaction/{QUERY}',
]);
// Keep non-template routes distinct from list, detail and composed pages.
const SPECIAL_PATHS = new Set([
    '/404', '/coin-unavailable', '/{COIN}/anchor_rows/{NETWORK}/{ROW_ROOT}',
]);
const STATIC_PATHS = new Set([
    '/about', '/api', '/privacy', '/terms', '/{COIN}/terms',
]);
const COMPOSED_PATHS = new Set([
    '/{COIN}/governance', '/{COIN}/mempool',
]);
const MENU_PATHS = new Set(
    [...dataMenuSource.matchAll(/\bpath:\s*'([^']+)'/g)].map((match) => match[1]),
);
const LIST_PATHS = new Set([
    ...[...MENU_PATHS].filter((path) => !['governance', 'mempool'].includes(path)),
    'history',
]);

function lastSegment(path) {
    return path.slice(path.lastIndexOf('/') + 1);
}

export function pageType(path) {
    if (CORE_PATHS.has(path)) return 'core';
    if (REDIRECT_PATHS.has(path)) return 'redirect';
    if (SPECIAL_PATHS.has(path)) return 'special';
    if (STATIC_PATHS.has(path)) return 'static';
    if (COMPOSED_PATHS.has(path)) return 'composed';
    if (LIST_PATHS.has(lastSegment(path))) return 'list';
    if (path.includes('{QUERY}')) return 'detail';
    throw new Error(`route has no page inventory type: ${path}`);
}

function apiPath(path, type) {
    if (type === 'list') return `/{COIN}/api/${lastSegment(path)}`;

    const directPaths = {
        '/search': '/{COIN}/api/search/{QUERY}',
        '/{COIN}/search': '/{COIN}/api/search/{QUERY}',
        '/{COIN}/token/{QUERY}': '/{COIN}/api/token/{QUERY}',
        '/{COIN}/address/{QUERY}': '/{COIN}/api/address/{QUERY}',
        '/{COIN}/action/{QUERY}': '/{COIN}/api/action/{QUERY}',
        '/{COIN}/dispenser/{QUERY}': '/{COIN}/api/action/{QUERY}',
        '/{COIN}/market/{QUERY}': '/{COIN}/api/market/{TICK1}/{TICK2}',
        '/{COIN}/anchor_rows/{NETWORK}/{ROW_ROOT}': '/{COIN}/api/anchor_rows/{NETWORK}/{ROW_ROOT}',
    };
    if (directPaths[path]) return directPaths[path];
    if (type === 'detail') return `/{COIN}/api/${path.split('/')[2]}/{QUERY}`;
    return null;
}

function templateShape(template) {
    return template.replace(/\{[^{}]+\}/g, '{}');
}

function apiEndpoint(path, template) {
    if (template === null) return null;

    const matches = Object.entries(endpoints).filter(([, candidate]) => (
        typeof candidate === 'string' && templateShape(candidate) === templateShape(template)
    ));
    const routeName = path.split('/')[2];
    const match = matches.find(([name]) => name === routeName) ?? matches[0];
    if (!match) throw new Error(`route ${path} has no endpoint registry entry for ${template}`);
    return match[0];
}

function materialize(path) {
    return path
        .replace('{COIN}', 'TBTC')
        .replace('{QUERY}', 'inventory-query')
        .replace('{NETWORK}', 'testnet')
        .replace('{ROW_ROOT}', 'ab'.repeat(32));
}

function pageStatus(path) {
    const result = resolveLocation(
        { pathname: materialize(path), search: '' },
        {
            coinNetwork: (coin) => (coin === 'TBTC' ? 'testnet' : null),
            defaultNetwork: 'testnet',
            legacyBase: '',
            origin: '',
            rememberedNetwork: 'testnet',
        },
    );
    return result.kind === 'page' ? 'new' : 'old';
}

export async function buildInventory() {
    const openapi = JSON.parse(await readFile(resolve(explorerRoot, 'docs/openapi.json'), 'utf8'));
    const inventory = Object.keys(legacyRoutes.html).map((path) => {
        const type = pageType(path);
        const endpoint = apiPath(path, type);
        if (endpoint !== null && !openapi.paths[endpoint]) {
            throw new Error(`route ${path} reads an undocumented API path: ${endpoint}`);
        }
        const entry = { path, type, apiEndpoint: apiEndpoint(path, endpoint) };
        if (type === 'composed') entry.composed = true;
        entry.status = pageStatus(path);
        return entry;
    });

    if (inventory.length !== 118) {
        throw new Error(`expected 118 legacy routes, found ${inventory.length}`);
    }
    return inventory;
}

export async function writeInventory() {
    const inventory = await buildInventory();
    const output = resolve(explorerRoot, 'web/src/legacy/pageInventory.json');
    await writeFile(output, `${JSON.stringify(inventory, null, 2)}\n`);
    return inventory;
}

if (process.argv[1] && resolve(process.argv[1]) === toolFile) {
    writeInventory().then(
        (inventory) => process.stdout.write(`wrote ${inventory.length} routes\n`),
        (error) => {
            process.stderr.write(`${error.message}\n`);
            process.exitCode = 1;
        },
    );
}
