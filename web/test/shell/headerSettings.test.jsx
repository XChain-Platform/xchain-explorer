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
import { Header } from '../../src/shell/Header.jsx';
import styles from '../../src/shell/topMenu.module.css';
import { listConfig } from '../../src/templates/listRegistry.js';

const originalMatchMedia = window.matchMedia;

function stubPhone(matches) {
    window.matchMedia = vi.fn(() => ({
        matches,
        media: '(max-width: 720px)',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    }));
}

afterEach(() => {
    cleanup();
    window.matchMedia = originalMatchMedia;
});

describe('header settings design', () => {
    it('shows the settings gear without the old network switch or language label', () => {
        stubPhone(false);
        render(<Header network="testnet" />);

        expect(screen.getByRole('button', { name: 'Settings' })).toBeTruthy();
        expect(screen.queryByRole('radiogroup', { name: 'Network' })).toBeNull();
        expect(screen.queryByText('EN')).toBeNull();
    });

    it('renders an icon beside every desktop header item label', () => {
        stubPhone(false);
        render(<Header network="testnet" />);

        const primary = screen.getByRole('navigation', { name: 'Primary navigation' });
        expect(within(primary).queryAllByRole('link')).toHaveLength(0);
        ['Blockchain', 'Trade', 'Network', 'Developers'].forEach((label) => {
            expect(screen.getByRole('button', { name: label }).querySelector('svg'))
                .toBeTruthy();
        });
        expect(screen.getByRole('link', { name: 'About' }).querySelector('svg')).toBeTruthy();
    });

    it('uses the stored preferred chain for header links without a page coin', () => {
        stubPhone(false);
        const storage = {
            getItem: (key) => (key === 'xchain-explorer.pref.chain' ? 'DOGE' : null),
            setItem: vi.fn(),
        };
        render(<Header network="testnet" storage={storage} />);

        const trigger = screen.getByRole('button', { name: 'Blockchain' });
        fireEvent.click(trigger);
        const panel = within(document.getElementById(trigger.getAttribute('aria-controls')));
        expect(panel.getAllByRole('link', { name: 'Tokens' }).length).toBeGreaterThan(0);
        panel.getAllByRole('link').forEach((link) => {
            const match = link.getAttribute('href').match(/^\/([^/]+)\/([^/]+)$/);
            if (!match) return;
            const [, root, path] = match;
            const allChains = path === 'mempool' || listConfig(path)?.multiChain === true;
            expect(root).toBe(allChains ? 'testnet' : 'TDOGE');
        });
    });

    it('opens the phone menu as a full-width dropdown under the header', () => {
        stubPhone(true);
        render(<Header network="testnet" />);

        const header = screen.getByRole('banner');
        vi.spyOn(header, 'getBoundingClientRect').mockReturnValue({ bottom: 62 });
        fireEvent.click(screen.getByRole('button', { name: 'Menu' }));

        const dropdown = screen.getByRole('navigation', { name: 'Menu links' });
        expect(dropdown.classList.contains(styles.phoneDropdown)).toBe(true);
        expect(dropdown.style.getPropertyValue('--phone-menu-top')).toBe('62px');
        expect(screen.queryByRole('dialog', { name: 'Menu links' })).toBeNull();
        const dropdownQueries = within(dropdown);
        expect(dropdownQueries.getAllByRole('heading', { level: 2 }).map(
            (heading) => heading.textContent,
        )).toEqual(['Blockchain', 'Trade', 'Network', 'Developers']);
        dropdownQueries.getAllByRole('heading', { level: 2 }).forEach((heading) => {
            expect(heading.querySelector('svg')).toBeTruthy();
        });
        const about = dropdownQueries.getByRole('link', { name: 'About' });
        expect(about.querySelector('svg')).toBeTruthy();
        expect(dropdown.lastElementChild.lastElementChild).toBe(about);
    });
});
