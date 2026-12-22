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

import legacyRoutes from '../../../src/explorer/routes/static_and_html.js';
import { DATA_MENU } from '../../src/shell/dataMenu.js';
import { buildInventory, PAGE_TYPES } from '../../tools/page-inventory.mjs';

const inventory = JSON.parse(readFileSync(
    resolve(process.cwd(), 'web/src/legacy/pageInventory.json'),
    'utf8',
));

describe('legacy page inventory', () => {
    it('matches the generator and all 118 source routes', async () => {
        expect(inventory).toEqual(await buildInventory());
        expect(inventory).toHaveLength(118);
        expect(inventory.map(({ path }) => path)).toEqual(Object.keys(legacyRoutes.html));
    });

    it('assigns every route exactly one known type', () => {
        const paths = new Set();
        inventory.forEach((entry) => {
            expect(Object.hasOwn(entry, 'type'), entry.path).toBe(true);
            expect(PAGE_TYPES, entry.path).toContain(entry.type);
            expect(Object.hasOwn(entry, 'types'), entry.path).toBe(false);
            expect(paths.has(entry.path), entry.path).toBe(false);
            paths.add(entry.path);
        });
    });

    it('marks exactly the routes resolved to shell pages as new', () => {
        const expectedOldPaths = [
            '/',
            '/search',
            '/404',
            '/coin-unavailable',
            '/{COIN}',
            '/{COIN}/search',
            '/{COIN}/market/{QUERY}',
            '/{COIN}/transaction/{QUERY}',
            '/{COIN}/anchor_rows/{NETWORK}/{ROW_ROOT}',
        ];
        const oldPaths = inventory.filter(({ status }) => status === 'old')
            .map(({ path }) => path);

        expect(new Set(oldPaths)).toEqual(new Set(expectedOldPaths));
        expect(inventory.filter(({ status }) => status === 'new')).toHaveLength(
            inventory.length - expectedOldPaths.length,
        );
    });

    it('contains every menu path exactly once', () => {
        const menuPaths = [
            DATA_MENU.history.path,
            ...DATA_MENU.groups.flatMap(({ items }) => items.map(({ path }) => path)),
        ];
        menuPaths.forEach((path) => {
            expect(
                inventory.filter((entry) => entry.path === `/{COIN}/${path}`),
                path,
            ).toHaveLength(1);
        });
    });

    it('has 86 list pages: 85 menu items plus History', () => {
        expect(inventory.filter(({ type }) => type === 'list')).toHaveLength(86);
        expect(inventory.find(({ path }) => path === '/{COIN}/governance')).toMatchObject({
            type: 'composed', apiEndpoint: null, composed: true,
        });
        expect(inventory.find(({ path }) => path === '/{COIN}/mempool')).toMatchObject({
            type: 'composed', apiEndpoint: null, composed: true,
        });
    });
});
