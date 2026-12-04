// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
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
import layoutStyles from '../../src/shell/layout.module.css';
import styles from '../../src/shell/shell.module.css';

afterEach(cleanup);

describe('header brand', () => {
    it('renders the logo in the shared header container', () => {
        render(<Header network="testnet" navigate={vi.fn()} />);

        const brand = screen.getByRole('link', { name: 'XChain Explorer' });
        const images = brand.querySelectorAll('img');
        expect(brand.textContent).toBe('');
        expect(images).toHaveLength(1);
        expect(images[0].getAttribute('alt')).toBe('XChain Explorer');
        expect(images[0].hasAttribute('width')).toBe(false);
        expect(images[0].hasAttribute('height')).toBe(false);
        expect(images[0].classList.contains(styles.logo)).toBe(true);
        expect(brand.parentElement.classList.contains(layoutStyles.container)).toBe(true);
        expect(brand.parentElement.classList.contains(styles.headerInner)).toBe(true);
    });

    it('keeps the network and language choices in settings', () => {
        render(<Header network="testnet" navigate={vi.fn()} />);

        fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
        const settings = within(screen.getByRole('dialog', { name: 'Settings' }));
        expect(settings.getByRole('combobox', { name: 'Network' })).toBeTruthy();
        const language = settings.getByRole('combobox', { name: 'Language' });
        expect(language.value).toBe('en');
        expect(settings.getByText('EN')).toBeTruthy();
    });
});
