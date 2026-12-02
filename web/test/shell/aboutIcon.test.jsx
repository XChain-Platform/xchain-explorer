// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { menuLinks } from '../../src/shell/menuLinks.js';
import { PhoneTaskMenu } from '../../src/shell/PhoneTaskMenu.jsx';
import { TopMenu } from '../../src/shell/TopMenu.jsx';

const originalMatchMedia = window.matchMedia;
const about = { label: 'About', href: '/about' };

afterEach(() => {
    cleanup();
    window.matchMedia = originalMatchMedia;
});

describe('About menu icon', () => {
    it('renders an icon in the desktop About link', () => {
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

        expect(screen.getByRole('link', { name: 'About' }).querySelector('svg')).toBeTruthy();
    });

    it('renders an icon in the phone About row', () => {
        render(<PhoneTaskMenu menus={[]} about={about} />);

        expect(screen.getByRole('link', { name: 'About' }).querySelector('svg')).toBeTruthy();
    });
});
