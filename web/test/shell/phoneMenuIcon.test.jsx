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
import { TopMenu } from '../../src/shell/TopMenu.jsx';

const originalMatchMedia = window.matchMedia;

afterEach(() => {
    cleanup();
    window.matchMedia = originalMatchMedia;
});

describe('phone menu trigger', () => {
    it('shows only an icon while keeping the accessible name', () => {
        window.matchMedia = vi.fn(() => ({
            matches: true,
            media: '(max-width: 720px)',
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        }));
        render(<TopMenu links={menuLinks({ legacyBase: '', network: 'testnet' })} />);

        const trigger = screen.getByRole('button', { name: 'Menu' });
        expect(trigger.textContent).toBe('');
        expect(trigger.getAttribute('aria-label')).toBe('Menu');
        expect(trigger.querySelector('svg')).toBeTruthy();
    });
});
