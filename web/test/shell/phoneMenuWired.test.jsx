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
import { TopMenu } from '../../src/shell/TopMenu.jsx';

const originalMatchMedia = window.matchMedia;

afterEach(() => {
    cleanup();
    window.matchMedia = originalMatchMedia;
});

describe('wired phone task menu', () => {
    it('opens from the hamburger with 16 Start here tiles and About last', () => {
        window.matchMedia = vi.fn(() => ({
            matches: true,
            media: '(max-width: 1199px)',
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        }));
        render(
            <TopMenu links={menuLinks({ legacyBase: '/legacy', network: 'testnet' })} />,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
        const dropdown = screen.getByRole('navigation', { name: 'Menu links' });
        const startHereTiles = within(dropdown)
            .getAllByRole('list', { name: /Start here$/ })
            .flatMap((list) => within(list).getAllByRole('listitem'));
        const about = within(dropdown).getByRole('link', { name: 'About' });

        expect(startHereTiles).toHaveLength(16);
        expect(dropdown.lastElementChild.lastElementChild).toBe(about);
        expect(about.getAttribute('href')).toBe('/legacy/about');
    });
});
