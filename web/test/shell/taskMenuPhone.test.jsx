// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Code } from 'lucide-react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DATA_MENU } from '../../src/shell/dataMenu.js';
import { PhoneTaskMenu } from '../../src/shell/PhoneTaskMenu.jsx';
import { TASK_MENUS } from '../../src/shell/taskMenus.js';

function linkedMenus() {
    const dataGroups = new Map(DATA_MENU.groups.map((group) => [group.label, group]));

    const resolveGroup = (label) => {
        if (label === 'History') {
            return {
                label,
                icon: DATA_MENU.history.icon,
                single: true,
                items: [{ ...DATA_MENU.history, href: '/history' }],
            };
        }
        if (label === 'API') {
            return {
                label,
                icon: Code,
                single: true,
                items: [{ label, icon: Code, href: '/api' }],
            };
        }

        const group = dataGroups.get(label);
        return {
            label,
            icon: group.icon,
            single: false,
            items: group.items.map((item) => ({
                ...item,
                href: `/${item.path}`,
            })),
        };
    };

    return TASK_MENUS.map((menu) => {
        const columns = menu.columns.map((column) => column.map(resolveGroup));
        const groups = new Map(columns.flat().map((group) => [group.label, group]));
        const featured = menu.featured.map((item) => {
            const page = groups.get(item.group).items.find(({ label }) => label === item.item);
            return { ...page, group: item.group, note: item.note };
        });

        return {
            ...menu,
            columns,
            featured,
            pageCount: columns.flat().reduce((total, group) => total + group.items.length, 0),
        };
    });
}

const menus = linkedMenus();
const about = { label: 'About', href: '/about' };

afterEach(cleanup);

describe('PhoneTaskMenu', () => {
    it('shows all Start here tiles and four collapsed page rows', () => {
        render(<PhoneTaskMenu menus={menus} about={about} />);

        const startLists = screen.getAllByRole('list', { name: /Start here$/ });
        expect(startLists).toHaveLength(4);
        expect(startLists.flatMap((list) => within(list).getAllByRole('listitem'))).toHaveLength(16);

        const pageRows = screen.getAllByRole('button', { name: /^All \d+ .+ pages$/ });
        expect(pageRows).toHaveLength(4);
        pageRows.forEach((row) => expect(row.getAttribute('aria-expanded')).toBe('false'));
        expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
    });

    it('expands Trade in place with its groups and linked item tiles', () => {
        render(<PhoneTaskMenu menus={menus} about={about} />);
        const trade = menus.find(({ key }) => key === 'trade');

        fireEvent.click(screen.getByRole('button', {
            name: `All ${trade.pageCount} Trade pages`,
        }));

        const tradeSection = screen.getByRole('heading', { name: 'Trade' }).closest('section');
        const tradeQueries = within(tradeSection);
        expect(tradeQueries.getAllByRole('heading', { level: 3 }).map(
            (heading) => heading.textContent,
        )).toEqual(trade.columns.flat().map((group) => group.label));
        expect(tradeQueries.getAllByRole('link')).toHaveLength(
            trade.featured.length + trade.pageCount,
        );
        tradeQueries.getAllByRole('link').forEach((link) => {
            expect(link.querySelector('svg'), link.textContent).toBeTruthy();
        });
    });

    it('keeps About as the last row', () => {
        const { container } = render(<PhoneTaskMenu menus={menus} about={about} />);
        const lastRow = container.firstElementChild.lastElementChild;

        expect(lastRow).toBe(screen.getByRole('link', { name: 'About' }));
        expect(lastRow.getAttribute('href')).toBe('/about');
    });
});
