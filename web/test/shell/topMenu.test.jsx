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
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Header } from '../../src/shell/Header.jsx';
import { DATA_MENU, DATA_MENU_ITEM_COUNT } from '../../src/shell/dataMenu.js';
import { menuLinks } from '../../src/shell/menuLinks.js';
import { TASK_MENUS } from '../../src/shell/taskMenus.js';
import { TopMenu } from '../../src/shell/TopMenu.jsx';
import styles from '../../src/shell/topMenu.module.css';
import { listConfig } from '../../src/templates/listRegistry.js';

const templatePath = resolve(process.cwd(), 'src/content/components/nav/template.html');
const template = readFileSync(templatePath, 'utf8');
const originalMatchMedia = window.matchMedia;

function label(text) {
    return text.replaceAll('&amp;', '&').trim();
}

function listHref(network, coin, path) {
    const root = listConfig(path)?.multiChain === true ? network : coin;
    return `/${root}/${path}`;
}

function item(anchor) {
    return {
        label: label(anchor.match(/<\/i>\s*([^<]+)/)?.[1]),
        path: anchor.match(/href="\/\{COIN\}\/([^"]+)"/)?.[1],
    };
}

function legacyDataMenu() {
    const block = template.match(
        /<li class="nav-item dropdown d-none" id="data-menu">([\s\S]*?)(?=<li class="nav-item" id="api-menu">)/,
    )?.[1];
    const history = block.match(
        /<a class="dropdown-item rounded fw-semibold mb-1"[\s\S]*?<\/a>/,
    )?.[0];
    const groups = [...block.matchAll(
        /<div class="xc-navmega-group">([\s\S]*?)<\/div>/g,
    )].map(([, group]) => ({
        label: label(group.match(/<h6 class="dropdown-header">([^<]+)<\/h6>/)?.[1]),
        items: [...group.matchAll(
            /<a class="dropdown-item rounded"[\s\S]*?<\/a>/g,
        )].map(([anchor]) => item(anchor)),
    }));

    return { history: item(history), groups };
}

function stubPhone(matches) {
    window.matchMedia = vi.fn(() => ({
        matches,
        media: '(max-width: 1199px)',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    }));
}

afterEach(() => {
    cleanup();
    window.matchMedia = originalMatchMedia;
});

describe('top menu', () => {
    it('keeps every legacy Data item label and path', () => {
        const expected = legacyDataMenu();
        const count = 1 + expected.groups.reduce(
            (total, group) => total + group.items.length,
            0,
        );
        const expectedItems = [expected.history, ...expected.groups.flatMap(({ items }) => items)];
        const actualItems = [
            DATA_MENU.history,
            ...DATA_MENU.groups.flatMap(({ items }) => items),
        ].map(({ label: itemLabel, path }) => ({ label: itemLabel, path }));
        const byPath = (left, right) => left.path.localeCompare(right.path);

        expect(actualItems.sort(byPath)).toEqual(expectedItems.sort(byPath));
        expect(DATA_MENU_ITEM_COUNT).toBe(count);
        expect(DATA_MENU_ITEM_COUNT).toBe(88);
    });

    it('mounts the four task triggers and About after an empty primary navigation', () => {
        stubPhone(false);
        render(
            <Header
                config={{ legacyBase: 'https://legacy.example' }}
                network="testnet"
                coin="TDOGE"
                page="token"
            />,
        );

        const primary = screen.getByRole('navigation', { name: 'Primary navigation' });
        const blockchain = screen.getByRole('button', { name: 'Blockchain' });
        expect(within(primary).queryAllByRole('link')).toHaveLength(0);
        expect(primary.compareDocumentPosition(blockchain)
            & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(TASK_MENUS.map(({ label: menuLabel }) => (
            screen.getByRole('button', { name: menuLabel }).textContent
        ))).toEqual(['Blockchain', 'Trade', 'Network', 'Developers']);
        expect(screen.queryByRole('button', { name: 'Data' })).toBeNull();
        expect(screen.queryByRole('link', { name: 'API' })).toBeNull();
        expect(screen.getByRole('link', { name: 'About' }).getAttribute('href')).toBe(
            '/about',
        );
    });

    it('uses the detail coin and the home network BTC coin in task links', () => {
        stubPhone(false);
        const { unmount } = render(
            <Header
                config={{ legacyBase: 'https://legacy.example/' }}
                network="testnet"
                coin="TDOGE"
            />,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Blockchain' }));
        const menuId = screen.getByRole('button', { name: 'Blockchain' })
            .getAttribute('aria-controls');
        const panel = within(document.getElementById(menuId));
        expect(panel.getByRole('link', { name: 'History' }).getAttribute('href')).toBe(
            listHref('testnet', 'TDOGE', 'history'),
        );
        panel.getAllByRole('link').forEach((link) => {
            expect(link.querySelector('svg'), link.textContent).toBeTruthy();
        });

        unmount();
        render(
            <Header config={{ legacyBase: 'https://legacy.example' }} network="regtest" />,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Blockchain' }));
        expect(screen.getByRole('link', { name: 'History' }).getAttribute('href')).toBe(
            listHref('regtest', 'RBTC', 'history'),
        );
    });

    it('toggles and dismisses a phone dropdown with task menus and About', () => {
        stubPhone(true);
        render(
            <Header
                config={{ legacyBase: 'https://legacy.example' }}
                network="testnet"
            />,
        );

        const header = screen.getByRole('banner');
        vi.spyOn(header, 'getBoundingClientRect').mockReturnValue({ bottom: 64 });
        const trigger = screen.getByRole('button', { name: 'Menu' });
        fireEvent.click(trigger);
        const dropdown = screen.getByRole('navigation', { name: 'Menu links' });
        const dropdownQueries = within(dropdown);

        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(dropdown.classList.contains(styles.phoneDropdown)).toBe(true);
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(dropdownQueries.getAllByRole('link')).toHaveLength(17);
        expect(dropdownQueries.getAllByRole('heading', { level: 2 }).map(
            (heading) => heading.textContent,
        )).toEqual(TASK_MENUS.map((menu) => menu.label));
        expect(dropdownQueries.getAllByRole('list', { name: /Start here$/ })
            .flatMap((list) => within(list).getAllByRole('listitem'))).toHaveLength(16);
        expect(dropdownQueries.getAllByRole('button', {
            name: /^All \d+ .+ pages$/,
        })).toHaveLength(4);
        const about = dropdownQueries.getByRole('link', { name: 'About' });
        expect(dropdown.lastElementChild.lastElementChild).toBe(about);
        expect(dropdown.style.getPropertyValue('--phone-menu-top')).toBe('64px');

        fireEvent.click(trigger);
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(screen.queryByRole('navigation', { name: 'Menu links' })).toBeNull();

        fireEvent.click(trigger);
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(screen.queryByRole('navigation', { name: 'Menu links' })).toBeNull();

        fireEvent.click(trigger);
        fireEvent.pointerDown(document.body);
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(screen.queryByRole('navigation', { name: 'Menu links' })).toBeNull();

        fireEvent.click(trigger);
        const firstLink = screen.getByRole('navigation', { name: 'Menu links' }).querySelector('a');
        firstLink.addEventListener('click', (event) => event.preventDefault());
        fireEvent.click(firstLink);
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(screen.queryByRole('navigation', { name: 'Menu links' })).toBeNull();
    });

    it('reports controlled phone menu changes and waits for its prop', () => {
        stubPhone(true);
        const links = menuLinks({ legacyBase: 'https://legacy.example', network: 'testnet' });
        const onMenuOpenChange = vi.fn();
        const { rerender } = render(
            <TopMenu
                links={links}
                menuOpen={false}
                onMenuOpenChange={onMenuOpenChange}
            />,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
        expect(onMenuOpenChange).toHaveBeenCalledTimes(1);
        expect(onMenuOpenChange).toHaveBeenCalledWith(true);
        expect(screen.queryByRole('navigation', { name: 'Menu links' })).toBeNull();

        rerender(
            <TopMenu
                links={links}
                menuOpen
                onMenuOpenChange={onMenuOpenChange}
            />,
        );
        expect(screen.getByRole('navigation', { name: 'Menu links' })).toBeTruthy();
    });

    it('uses a fixed full-width phone dropdown instead of sheet styling', () => {
        const css = readFileSync(
            resolve(process.cwd(), 'web/src/shell/topMenu.module.css'),
            'utf8',
        );
        const phoneDropdown = css.match(/\.phoneDropdown\s*\{([^}]*)\}/)?.[1] || '';

        expect(phoneDropdown).toMatch(/position:\s*fixed/);
        expect(phoneDropdown).toMatch(/left:\s*0/);
        expect(phoneDropdown).toMatch(/right:\s*0/);
        expect(css).not.toMatch(/\.sheet\b/);
        expect(css).not.toMatch(/\.backdrop\b/);
        expect(css).not.toContain('bottom-sheet');
    });
});
