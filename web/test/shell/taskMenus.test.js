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

import { DATA_MENU } from '../../src/shell/dataMenu.js';
import { menuLinks } from '../../src/shell/menuLinks.js';
import { TASK_MENUS } from '../../src/shell/taskMenus.js';

describe('TASK_MENUS', () => {
    it('partitions every data group, History and API exactly once', () => {
        const columnGroups = TASK_MENUS.flatMap(({ columns }) => columns.flat());
        const expectedGroups = [
            DATA_MENU.history.label,
            ...DATA_MENU.groups.map(({ label }) => label),
            'API',
        ];

        expect(columnGroups).toHaveLength(expectedGroups.length);
        expectedGroups.forEach((label) => {
            const occurrences = columnGroups.filter((groupLabel) => groupLabel === label);
            expect(occurrences, label).toHaveLength(1);
        });
    });

    it('keeps every featured entry in its own menu and points it at a real item', () => {
        const groups = new Map(DATA_MENU.groups.map((group) => [group.label, group]));

        TASK_MENUS.forEach((menu) => {
            const menuGroups = menu.columns.flat();

            expect(menu.featured, menu.label).toHaveLength(4);
            menu.featured.forEach(({ group, item }) => {
                expect(menuGroups, `${menu.label}: ${group}`).toContain(group);
                if (group === 'API') {
                    expect(item).toBe('API');
                    return;
                }

                const dataGroup = groups.get(group);
                expect(dataGroup, `${menu.label}: ${group}`).toBeTruthy();
                expect(
                    dataGroup.items.some(({ label }) => label === item),
                    `${menu.label}: ${group}: ${item}`,
                ).toBe(true);
            });
        });
    });

    it('labels the featured governance link without renaming its grouped item', () => {
        const links = menuLinks({ legacyBase: 'https://explorer.xchain.io', network: 'mainnet' });
        const networkMenu = links.menus.find(({ key }) => key === 'network');
        const featuredGovernance = networkMenu.featured.find(
            ({ href }) => href === 'https://explorer.xchain.io/BTC/governance',
        );
        const governanceGroup = networkMenu.columns
            .flat()
            .find(({ label }) => label === 'Governance');

        expect(featuredGovernance.label).toBe('Governance');
        expect(governanceGroup.items.find(({ href }) => (
            href === 'https://explorer.xchain.io/BTC/governance'
        )).label).toBe('Overview');
    });
});
