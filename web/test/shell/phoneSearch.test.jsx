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
import {
    act, cleanup, fireEvent, render, screen,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Header } from '../../src/shell/Header.jsx';

const originalMatchMedia = window.matchMedia;

function stubWidth(initialWidth) {
    let width = initialWidth;
    const mediaByQuery = new Map();
    window.matchMedia = vi.fn((query) => {
        if (!mediaByQuery.has(query)) {
            const listeners = new Set();
            mediaByQuery.set(query, {
                get matches() {
                    return query === '(max-width: 720px)' ? width <= 720 : width <= 1199;
                },
                media: query,
                addEventListener: (type, listener) => {
                    if (type === 'change') listeners.add(listener);
                },
                removeEventListener: (type, listener) => {
                    if (type === 'change') listeners.delete(listener);
                },
                listeners,
            });
        }
        return mediaByQuery.get(query);
    });
    return {
        setWidth(nextWidth) {
            const previous = [...mediaByQuery.values()].map((media) => [
                media,
                media.matches,
            ]);
            width = nextWidth;
            previous.forEach(([media, matches]) => {
                if (matches === media.matches) return;
                media.listeners.forEach((listener) => listener({
                    matches: media.matches,
                    media: media.media,
                }));
            });
        },
    };
}

function renderHeader(props = {}) {
    return render(<Header network="testnet" page="home" {...props} />);
}

function openPhoneSearch() {
    const trigger = screen.getByRole('button', { name: 'Open search' });
    fireEvent.click(trigger);
    return { trigger, input: screen.getByRole('combobox', { name: 'Search the explorer' }) };
}

afterEach(() => {
    cleanup();
    window.matchMedia = originalMatchMedia;
});

describe('phone header search', () => {
    it('opens and focuses from an accessible glass while keeping the closed input untabbable', () => {
        stubWidth(390);
        renderHeader();

        const trigger = screen.getByRole('button', { name: 'Open search' });
        const input = screen.getByRole('combobox', { name: 'Search the explorer' });
        expect(trigger.getAttribute('type')).toBe('button');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(trigger.getAttribute('aria-controls')).toBe(input.id);
        expect(input.tabIndex).toBe(-1);

        fireEvent.click(trigger);

        expect(screen.getByRole('button', { name: 'Search' }).getAttribute('type')).toBe('submit');
        expect(input.tabIndex).toBe(0);
        expect(document.activeElement).toBe(input);
        expect(screen.getByRole('link', { name: 'XChain Explorer' }).className)
            .toMatch(/brandHidden/);
    });

    it('keeps an empty submitted search open and focused', () => {
        stubWidth(390);
        renderHeader();
        const { input } = openPhoneSearch();

        fireEvent.click(screen.getByRole('button', { name: 'Search' }));

        expect(screen.getByRole('button', { name: 'Search' })).toBeTruthy();
        expect(document.activeElement).toBe(input);
    });

    it('reopens with text without submitting the opening click', () => {
        stubWidth(390);
        const navigate = vi.fn();
        renderHeader({ navigate });
        const { input } = openPhoneSearch();
        fireEvent.change(input, { target: { value: 'red duck' } });
        fireEvent.click(screen.getByRole('button', { name: 'Search' }));
        expect(navigate).toHaveBeenCalledTimes(1);

        const trigger = screen.getByRole('button', { name: 'Open search' });
        expect(fireEvent.click(trigger)).toBe(false);

        expect(screen.getByRole('button', { name: 'Search' })).toBeTruthy();
        expect(document.activeElement).toBe(input);
        expect(navigate).toHaveBeenCalledTimes(1);
    });

    it('closes after a submitted query or a picked suggestion', () => {
        stubWidth(390);
        const navigate = vi.fn();
        renderHeader({ navigate });
        let { input } = openPhoneSearch();
        fireEvent.change(input, { target: { value: 'tx hash' } });
        fireEvent.click(screen.getByRole('button', { name: 'Search' }));

        expect(navigate).toHaveBeenCalledWith('/testnet/search/tx%20hash');
        expect(screen.getByRole('button', { name: 'Open search' })).toBeTruthy();

        ({ input } = openPhoneSearch());
        fireEvent.change(input, { target: { value: 'valid' } });
        const suggestion = screen.getAllByRole('option')[0];
        suggestion.addEventListener('click', (event) => event.preventDefault(), { once: true });
        fireEvent.click(suggestion);
        expect(screen.getByRole('button', { name: 'Open search' })).toBeTruthy();
    });

    it('keeps modified phone picks and every desktop pick open', () => {
        stubWidth(1200);
        renderHeader();
        let input = screen.getByRole('combobox', { name: 'Search the explorer' });
        fireEvent.change(input, { target: { value: 'valid' } });
        let suggestion = screen.getAllByRole('option')[0];
        suggestion.addEventListener('click', (event) => event.preventDefault());
        fireEvent.click(suggestion);
        expect(screen.getByRole('listbox')).toBeTruthy();
        fireEvent.click(suggestion, { metaKey: true });
        expect(screen.getByRole('listbox')).toBeTruthy();

        cleanup();
        stubWidth(390);
        renderHeader();
        ({ input } = openPhoneSearch());
        fireEvent.change(input, { target: { value: 'valid' } });
        suggestion = screen.getAllByRole('option')[0];
        suggestion.addEventListener('click', (event) => event.preventDefault());
        [
            { metaKey: true },
            { ctrlKey: true },
            { shiftKey: true },
            { altKey: true },
        ].forEach((modifiers) => {
            fireEvent.click(suggestion, modifiers);
            expect(screen.getByRole('listbox')).toBeTruthy();
            expect(screen.getByRole('button', { name: 'Search' })).toBeTruthy();
        });
        fireEvent.click(suggestion, { button: 1 });
        expect(screen.getByRole('listbox')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Search' })).toBeTruthy();
    });

    it('uses two-step Escape anywhere inside the open phone search', () => {
        stubWidth(390);
        renderHeader();
        const { trigger, input } = openPhoneSearch();
        fireEvent.change(input, { target: { value: 'valid' } });
        const suggestion = screen.getAllByRole('option')[0];
        suggestion.addEventListener('click', (event) => event.preventDefault(), { once: true });
        fireEvent.click(suggestion, { metaKey: true });
        const glass = screen.getByRole('button', { name: 'Search' });
        glass.focus();

        fireEvent.keyDown(glass, { key: 'Escape' });
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(screen.getByRole('button', { name: 'Search' })).toBe(glass);

        fireEvent.keyDown(glass, { key: 'Escape' });
        expect(screen.getByRole('button', { name: 'Open search' })).toBe(trigger);
        expect(document.activeElement).toBe(trigger);
    });

    it('uses Escape for suggestions first, then closes and returns focus to the glass', () => {
        stubWidth(390);
        renderHeader();
        const { trigger, input } = openPhoneSearch();
        fireEvent.change(input, { target: { value: 'valid' } });
        expect(screen.getByRole('listbox')).toBeTruthy();

        fireEvent.keyDown(input, { key: 'Escape' });
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(screen.getByRole('button', { name: 'Search' })).toBeTruthy();

        fireEvent.keyDown(input, { key: 'Escape' });
        expect(screen.getByRole('button', { name: 'Open search' })).toBe(trigger);
        expect(document.activeElement).toBe(trigger);
    });

    it('closes on an outside tap and when settings or the menu opens', () => {
        stubWidth(390);
        renderHeader();
        openPhoneSearch();
        fireEvent.pointerDown(document.body);
        expect(screen.getByRole('button', { name: 'Open search' })).toBeTruthy();

        openPhoneSearch();
        fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
        expect(screen.getByRole('button', { name: 'Open search' })).toBeTruthy();
        expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy();

        openPhoneSearch();
        fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
        expect(screen.getByRole('button', { name: 'Open search' })).toBeTruthy();
        expect(screen.getByRole('navigation', { name: 'Menu links' })).toBeTruthy();
    });

    it('resets the open phone state when leaving phone width', () => {
        const viewport = stubWidth(390);
        renderHeader();
        openPhoneSearch();

        act(() => viewport.setWidth(844));
        fireEvent.pointerDown(document.body);
        act(() => viewport.setWidth(390));

        expect(screen.getByRole('button', { name: 'Open search' })).toBeTruthy();
        expect(screen.getByRole('link', { name: 'XChain Explorer' }).className)
            .not.toMatch(/brandHidden/);
    });

    it('closes desktop suggestions when entering phone width', () => {
        const viewport = stubWidth(844);
        renderHeader();
        const input = screen.getByRole('combobox', { name: 'Search the explorer' });
        fireEvent.change(input, { target: { value: 'valid' } });
        expect(screen.getByRole('listbox')).toBeTruthy();

        act(() => viewport.setWidth(390));

        expect(screen.getByRole('button', { name: 'Open search' })).toBeTruthy();
        expect(screen.queryByRole('listbox')).toBeNull();
    });

    it('preserves desktop keyboard selection across outside close and refocus', () => {
        stubWidth(1300);
        const navigate = vi.fn();
        renderHeader({ navigate });
        const input = screen.getByRole('combobox', { name: 'Search the explorer' });
        fireEvent.change(input, { target: { value: 'valid' } });
        fireEvent.keyDown(input, { key: 'ArrowDown' });
        fireEvent.click(document.body);
        fireEvent.focus(input);

        fireEvent.keyDown(input, { key: 'Enter' });

        expect(navigate).toHaveBeenCalledWith('/TBTC/validators');
    });

    it('keeps focus on menu and settings controls when they close search', () => {
        stubWidth(390);
        renderHeader();
        openPhoneSearch();
        const menu = screen.getByRole('button', { name: 'Menu' });
        menu.focus();
        fireEvent.keyDown(menu, { key: 'Enter' });
        fireEvent.click(menu);
        expect(screen.getByRole('navigation', { name: 'Menu links' })).toBeTruthy();
        expect(document.activeElement).toBe(menu);

        fireEvent.click(menu);
        openPhoneSearch();
        const settings = screen.getByRole('button', { name: 'Settings' });
        settings.focus();
        fireEvent.keyDown(settings, { key: 'Enter' });
        fireEvent.click(settings);
        expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Open search' })).toBeTruthy();
        expect(document.activeElement).toBe(settings);
    });

    it('lets desktop suggestion Escape reach document listeners but isolates phone steps', () => {
        stubWidth(1200);
        renderHeader();
        let input = screen.getByRole('combobox', { name: 'Search the explorer' });
        fireEvent.change(input, { target: { value: 'valid' } });
        const desktopListener = vi.fn();
        document.addEventListener('keydown', desktopListener, { once: true });
        fireEvent.keyDown(input, { key: 'Escape' });
        expect(desktopListener).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('listbox')).toBeNull();

        cleanup();
        stubWidth(390);
        renderHeader();
        ({ input } = openPhoneSearch());
        fireEvent.change(input, { target: { value: 'valid' } });
        const phoneListener = vi.fn();
        document.addEventListener('keydown', phoneListener, { once: true });
        fireEvent.keyDown(input, { key: 'Escape' });
        expect(phoneListener).not.toHaveBeenCalled();
        document.removeEventListener('keydown', phoneListener);
        expect(screen.queryByRole('listbox')).toBeNull();
        expect(screen.getByRole('button', { name: 'Search' })).toBeTruthy();
    });

    it('is always an open submit form from 721px upward', () => {
        stubWidth(800);
        renderHeader();

        expect(screen.queryByRole('button', { name: 'Open search' })).toBeNull();
        expect(screen.getByRole('button', { name: 'Search' }).getAttribute('type')).toBe('submit');
        expect(screen.getByRole('combobox').tabIndex).toBe(0);
    });

    it('pins the responsive widths, phone type size, and bounded suggestion panel', () => {
        const shellCss = readFileSync(
            resolve(process.cwd(), 'web/src/shell/shell.module.css'),
            'utf8',
        );
        const suggestCss = readFileSync(
            resolve(process.cwd(), 'web/src/shell/searchSuggest.module.css'),
            'utf8',
        );

        expect(shellCss).toMatch(
            /@media \(min-width: 721px\) and \(max-width: 1199px\)[\s\S]*?\.search\s*\{[^}]*flex:\s*0 1 300px[^}]*min-width:\s*0/s,
        );
        expect(shellCss).toMatch(
            /@media \(max-width: 720px\)[\s\S]*?\.searchOpen\s*\{[^}]*flex:\s*1 1 auto[^}]*width:\s*auto[^}]*min-width:\s*0[^}]*padding:\s*7px 8px[^}]*gap:\s*6px/s,
        );
        expect(shellCss).toMatch(
            /@media \(max-width: 720px\)[\s\S]*?\.search input\s*\{[^}]*font-size:\s*16px/s,
        );
        expect(suggestCss).toMatch(
            /@media \(max-width: 1199px\)[\s\S]*?\.panel\s*\{[^}]*width:\s*100%[^}]*max-width:\s*100vw/s,
        );
    });
});
