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
import { Footer } from '../../src/shell/Footer.jsx';
import { footerColumns } from '../../src/shell/footerLinks.js';
import { Header } from '../../src/shell/Header.jsx';
import { menuLinks } from '../../src/shell/menuLinks.js';

const menuState = vi.hoisted(() => ({ withoutHomeNav: false }));

vi.mock('../../src/shell/menuLinks.js', async (importOriginal) => {
    const original = await importOriginal();

    return {
        ...original,
        menuLinks: (...args) => {
            const menu = original.menuLinks(...args);
            if (!menuState.withoutHomeNav || menu === null) {
                return menu;
            }
            return {
                ...menu,
                nav: menu.nav.filter(({ label }) => label !== 'Home'),
            };
        },
    };
});

afterEach(() => {
    cleanup();
    menuState.withoutHomeNav = false;
});

describe('home href', () => {
    it('exposes the home href independently from navigation items', () => {
        expect(menuLinks({ legacyBase: '', network: 'testnet' }).home).toBe('/testnet');
        expect(menuLinks({ legacyBase: '', network: 'mainnet' }).home).toBe('/mainnet');
        expect(menuLinks({ legacyBase: '', coin: 'TDOGE', network: 'mainnet' }).home)
            .toBe('/testnet');
        expect(menuLinks({ legacyBase: '', coin: 'RLTC', network: 'mainnet' }).home)
            .toBe('/regtest');
    });

    it('uses the independent home href for the header brand', () => {
        render(<Header network="testnet" navigate={vi.fn()} />);

        expect(screen.getByRole('link', { name: 'XChain Explorer' }).getAttribute('href'))
            .toBe('/testnet');
    });

    it('keeps footer Home links when navigation has no Home item', () => {
        menuState.withoutHomeNav = true;

        const columns = footerColumns({ legacyBase: '', network: 'testnet' });
        expect(columns[0].links[0]).toMatchObject({ label: 'Home', href: '/testnet' });

        render(<Footer network="testnet" />);
        expect(screen.getAllByRole('link', { name: 'Home' })).toHaveLength(1);
    });
});
