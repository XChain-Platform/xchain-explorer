// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';

import legacyRoutes from '../../../src/explorer/routes/static_and_html.js';
import { DATA_MENU } from '../../src/shell/dataMenu.js';
import { listConfig } from '../../src/templates/listRegistry.js';

describe('DATA_MENU', () => {
    it('covers every current Data menu entry with icons and legacy routes', () => {
        const items = DATA_MENU.groups.flatMap(({ items: groupItems }) => groupItems);

        expect(DATA_MENU.history).toMatchObject({ label: 'History', path: 'history' });
        expect(DATA_MENU.history.icon).toBeTruthy();
        expect(DATA_MENU.groups).toHaveLength(16);
        expect(items).toHaveLength(87);

        DATA_MENU.groups.forEach((group) => {
            expect(group.icon, group.label).toBeTruthy();
            group.items.forEach((item) => {
                expect(item.icon, `${group.label}: ${item.label}`).toBeTruthy();
                expect(legacyRoutes.html, item.path).toHaveProperty(`/{COIN}/${item.path}`);
            });
        });
        expect(legacyRoutes.html).toHaveProperty(`/{COIN}/${DATA_MENU.history.path}`);
    });

    it('gets multi-chain behavior from the registered list config', () => {
        const tokens = DATA_MENU.groups
            .flatMap(({ items }) => items)
            .find(({ path }) => path === 'tokens');

        expect(tokens).toMatchObject({ label: 'Tokens', path: 'tokens' });
        expect(listConfig(tokens.path)).toHaveProperty('multiChain', true);
    });
});
