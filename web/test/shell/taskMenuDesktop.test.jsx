// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { menuLinks } from '../../src/shell/menuLinks.js';
import { TASK_MENUS } from '../../src/shell/taskMenus.js';
import { TopMenu } from '../../src/shell/TopMenu.jsx';

const originalMatchMedia = window.matchMedia;
const originalInnerWidth = window.innerWidth;

function renderDesktopMenu() {
    window.matchMedia = vi.fn(() => ({
        matches: false,
        media: '(max-width: 720px)',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    }));
    const links = menuLinks({
        legacyBase: 'https://legacy.example',
        network: 'testnet',
    });
    render(<TopMenu links={links} />);
}

afterEach(() => {
    cleanup();
    window.matchMedia = originalMatchMedia;
    Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: originalInnerWidth,
    });
    vi.restoreAllMocks();
});

describe('desktop task menu', () => {
    it('shows four icon triggers plus an icon About link', () => {
        renderDesktopMenu();

        TASK_MENUS.forEach(({ label }) => {
            const trigger = screen.getByRole('button', { name: label });
            expect(trigger.getAttribute('aria-expanded')).toBe('false');
            expect(trigger.querySelector('svg')).toBeTruthy();
        });
        const about = screen.getByRole('link', { name: 'About' });
        expect(about.getAttribute('href')).toBe('/about');
        expect(about.querySelector('svg')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'About' })).toBeNull();
    });

    it('opens Trade with four noted features, six groups and icons on every link', () => {
        renderDesktopMenu();
        const trigger = screen.getByRole('button', { name: 'Trade' });

        fireEvent.click(trigger);

        const panel = document.getElementById(trigger.getAttribute('aria-controls'));
        const queries = within(panel);
        const trade = TASK_MENUS.find(({ key }) => key === 'trade');
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(queries.getByRole('heading', { name: 'Start here' })).toBeTruthy();
        trade.featured.forEach(({ item, note }) => {
            const link = queries.getByRole('link', { name: `${item} ${note}` });
            expect(link.querySelector('svg')).toBeTruthy();
            expect(link.querySelector('small').textContent).toBe(note);
        });
        expect(queries.getAllByRole('heading', { level: 3 }).map(
            (heading) => heading.textContent,
        )).toEqual(['Orders', 'Swaps', 'Dispensers', 'Coinpay', 'Cross-Chain', 'Betting']);
        queries.getAllByRole('link').forEach((link) => {
            expect(link.querySelector('svg'), link.textContent).toBeTruthy();
        });
    });

    it('positions Trade below its trigger and updates its clamped position on resize', () => {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 });
        renderDesktopMenu();
        const trigger = screen.getByRole('button', { name: 'Trade' });
        const rect = vi.spyOn(trigger, 'getBoundingClientRect')
            .mockReturnValue({ left: 100, bottom: 50 });

        fireEvent.click(trigger);

        const panel = document.getElementById(trigger.getAttribute('aria-controls'));
        expect(panel.style.getPropertyValue('--task-menu-left')).toBe('100px');
        expect(panel.style.getPropertyValue('--task-menu-top')).toBe('58px');

        rect.mockReturnValue({ left: 400, bottom: 60 });
        fireEvent(window, new Event('resize'));
        expect(panel.style.getPropertyValue('--task-menu-left')).toBe('388px');
        expect(panel.style.getPropertyValue('--task-menu-top')).toBe('68px');
    });

    it('clamps Developers inside the right viewport edge', () => {
        Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 });
        renderDesktopMenu();
        const trigger = screen.getByRole('button', { name: 'Developers' });
        vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({
            left: 1200,
            bottom: 50,
        });

        fireEvent.click(trigger);

        const panel = document.getElementById(trigger.getAttribute('aria-controls'));
        const developers = TASK_MENUS.find(({ key }) => key === 'developers');
        const width = Math.min(1440 - 32, 268 + developers.columns.length * 256);
        const left = Number.parseFloat(panel.style.getPropertyValue('--task-menu-left'));
        expect(left + width).toBeLessThanOrEqual(1424);
    });

    it('renders complete icon links for every task panel', () => {
        renderDesktopMenu();

        TASK_MENUS.forEach(({ label }) => {
            const trigger = screen.getByRole('button', { name: label });
            fireEvent.click(trigger);
            const panel = document.getElementById(trigger.getAttribute('aria-controls'));

            expect(panel).toBeTruthy();
            within(panel).getAllByRole('link').forEach((link) => {
                expect(link.querySelector('svg'), `${label}: ${link.textContent}`).toBeTruthy();
            });
        });
    });

    it('keeps one panel open and dismisses it with Escape or an outside press', () => {
        renderDesktopMenu();
        const trade = screen.getByRole('button', { name: 'Trade' });
        const network = screen.getByRole('button', { name: 'Network' });

        fireEvent.click(trade);
        fireEvent.click(network);
        expect(trade.getAttribute('aria-expanded')).toBe('false');
        expect(network.getAttribute('aria-expanded')).toBe('true');
        expect(document.querySelectorAll('[class*="megaMenu"]')).toHaveLength(1);

        fireEvent.keyDown(document, { key: 'Escape' });
        expect(network.getAttribute('aria-expanded')).toBe('false');
        expect(document.querySelector('[class*="megaMenu"]')).toBeNull();

        fireEvent.click(trade);
        fireEvent.pointerDown(document.body);
        expect(trade.getAttribute('aria-expanded')).toBe('false');
    });

    it('closes the open panel when one of its links is clicked', () => {
        renderDesktopMenu();
        const trade = screen.getByRole('button', { name: 'Trade' });
        fireEvent.click(trade);
        const panel = document.getElementById(trade.getAttribute('aria-controls'));
        const link = within(panel).getAllByRole('link')[0];
        document.addEventListener('click', (event) => event.preventDefault(), { once: true });

        fireEvent.click(link);

        expect(trade.getAttribute('aria-expanded')).toBe('false');
        expect(document.querySelector('[class*="megaMenu"]')).toBeNull();
    });
});
