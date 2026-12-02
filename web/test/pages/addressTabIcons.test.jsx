/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import {
    Activity, ArrowLeftRight, BookOpen, FileCode, FolderOpen, Landmark,
    LayoutDashboard,
} from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AddressView } from '../../src/pages/address/AddressPage.jsx';
import { ADDRESS_TABS } from '../../src/pages/address/addressTabs.js';

function renderAddress() {
    const client = {
        read: vi.fn(async () => ({ total: 0, data: [] })),
        readCount: vi.fn(async () => ({ total: 0, data: [] })),
    };

    return render(
        <AddressView
            coin="BTC"
            address="bc1qicons"
            data={{
                info: {},
                network: { coin: { name: 'Bitcoin' } },
                balances: { total: 0, data: [] },
                historyTotal: 0,
                historyFirst: null,
            }}
            client={client}
        />,
    );
}

function clipAfterVisibleTabs(tabs) {
    const strip = tabs[0].parentElement.parentElement;
    Object.defineProperty(strip, 'clientWidth', {
        configurable: true,
        value: ADDRESS_TABS.visible.length * 100,
    });
    tabs.forEach((tab, index) => {
        Object.defineProperties(tab, {
            offsetLeft: { configurable: true, value: index * 100 },
            offsetWidth: { configurable: true, value: 100 },
        });
    });
    fireEvent(window, new Event('resize'));
}

afterEach(cleanup);

describe('address tab icons', () => {
    it('renders an svg icon for every tab and More item', () => {
        const allTabs = [...ADDRESS_TABS.visible, ...ADDRESS_TABS.more];
        const groupIcons = new Map(allTabs.map(({ group, groupIcon }) => [group, groupIcon]));
        expect([...groupIcons]).toEqual([
            ['overview', LayoutDashboard],
            ['ledger', BookOpen],
            ['contracts', FileCode],
            ['activity', Activity],
            ['trading', ArrowLeftRight],
            ['content', FolderOpen],
            ['staking-governance', Landmark],
        ]);
        expect(allTabs.every((tab) => Object.prototype.propertyIsEnumerable.call(
            tab,
            'groupIcon',
        ))).toBe(true);

        renderAddress();

        const tabs = screen.getAllByRole('tab');
        expect(tabs).toHaveLength(ADDRESS_TABS.visible.length + ADDRESS_TABS.more.length);
        for (const tab of tabs) {
            expect(tab.querySelector('svg'), tab.textContent).not.toBeNull();
        }

        clipAfterVisibleTabs(tabs);
        fireEvent.click(screen.getByRole('button', { name: /More/ }));

        const moreItems = within(screen.getByRole('menu', { name: 'More tabs' }))
            .getAllByRole('menuitem');
        expect(moreItems).toHaveLength(ADDRESS_TABS.more.length);
        for (const item of moreItems) {
            expect(item.querySelector('svg'), item.textContent).not.toBeNull();
        }
    });
});
