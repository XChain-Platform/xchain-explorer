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
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Header } from '../../src/shell/Header.jsx';

const originalMatchMedia = window.matchMedia;

function stubPhone(matches = true) {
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

describe('phone header fit', () => {
    it('replaces the flat desktop links with five compact menu controls', () => {
        stubPhone(false);
        render(<Header network="testnet" page="home" />);

        expect(screen.getByRole('navigation', { name: 'Primary navigation' })
            .querySelectorAll('a')).toHaveLength(0);
        ['Blockchain', 'Trade', 'Network', 'Developers'].forEach((label) => {
            expect(screen.getByRole('button', { name: label }).querySelector('svg')).toBeTruthy();
        });
        expect(screen.getByRole('link', { name: 'About' }).querySelector('svg')).toBeTruthy();
    });

    it('keeps logo, search, gear and icon Menu controls on one ordered row', () => {
        const shellCss = readFileSync(
            resolve(process.cwd(), 'web/src/shell/shell.module.css'),
            'utf8',
        );
        const menuCss = readFileSync(
            resolve(process.cwd(), 'web/src/shell/topMenu.module.css'),
            'utf8',
        );
        const phone = shellCss.match(
            /@media \(max-width: 1199px\) \{([\s\S]*?)(?=\n@media |\s*$)/,
        )?.[1] || '';

        expect(phone).toMatch(/\.headerInner\s*\{[^}]*flex-wrap:\s*nowrap/s);
        expect(phone).toMatch(/\.search\s*\{[^}]*order:\s*2/s);
        expect(phone).toMatch(/\.settingsSlot\s*\{[^}]*order:\s*3/s);
        const phoneMenu = menuCss.match(
            /@media \(max-width: 1199px\) \{([\s\S]*?)(?=\n@media |\s*$)/,
        )?.[1] || '';
        expect(phoneMenu).toMatch(/\.phoneMenu\s*\{[^}]*order:\s*4/s);

        stubPhone();
        render(<Header network="testnet" page="home" />);
        expect(screen.getByRole('img', { name: 'XChain Explorer' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Open search' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Menu' }).querySelector('svg')).toBeTruthy();
        expect(screen.queryByRole('radiogroup', { name: 'Network' })).toBeNull();
    });

    it('allows only one phone dropdown to remain open', () => {
        stubPhone();
        render(<Header network="testnet" />);

        fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
        expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
        expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull();
        expect(screen.getByRole('navigation', { name: 'Menu links' })).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
        expect(screen.queryByRole('navigation', { name: 'Menu links' })).toBeNull();
        expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy();
    });
});
