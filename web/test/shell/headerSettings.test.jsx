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
        ['Home', 'Tokens', 'Actions', 'Markets', 'Validators'].forEach((label) => {
            expect(within(primary).getByRole('link', { name: label }).querySelector('svg'))
                .toBeTruthy();
        });
        ['Data', 'API', 'About'].forEach((label) => {
            const role = label === 'Data' ? 'button' : 'link';
            expect(screen.getByRole(role, { name: label }).querySelector('svg')).toBeTruthy();
        });
    });

    it('uses the stored preferred chain for header links without a page coin', () => {
        stubPhone(false);
        const storage = {
            getItem: (key) => (key === 'xchain-explorer.pref.chain' ? 'DOGE' : null),
            setItem: vi.fn(),
        };
        render(<Header network="testnet" storage={storage} />);

        expect(screen.getByRole('link', { name: 'Tokens' }).getAttribute('href')).toBe(
            '/TDOGE/tokens',
        );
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
        const headerLinks = [...dropdown.querySelectorAll(
            `.${styles.phoneNav} > a, .${styles.phoneMeta} > a`,
        )];
        expect(headerLinks.map((link) => link.textContent)).toEqual([
            'Home', 'Tokens', 'Actions', 'Markets', 'Validators', 'API', 'About',
        ]);
        headerLinks.forEach((link) => expect(link.querySelector('svg')).toBeTruthy());
        expect(within(dropdown).getByRole('heading', { name: 'Data' }).querySelector('svg'))
            .toBeTruthy();
    });
});
