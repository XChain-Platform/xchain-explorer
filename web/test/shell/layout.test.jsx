// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../../src/App.jsx';
import { Footer } from '../../src/shell/Footer.jsx';
import styles from '../../src/shell/layout.module.css';

const config = {
    defaultNetwork: 'testnet',
    legacyBase: 'https://legacy.example',
    theme: {},
};

function RoutePage({ page }) {
    return <main data-testid="route-page">{page === 'tx' ? 'transaction' : page}</main>;
}

const routes = {
    address: RoutePage,
    home: RoutePage,
    token: RoutePage,
    tx: RoutePage,
};

afterEach(cleanup);

describe('shared page layout', () => {
    it.each([
        ['home', '/testnet'],
        ['token', '/TDOGE/token/VELVETDUCK'],
        ['address', '/TBTC/address/tb1qexample'],
        ['transaction', '/TBTC/tx/abc123'],
    ])('renders the %s route inside the shared container', (name, path) => {
        window.history.replaceState(null, '', path);
        render(<App config={config} routes={routes} />);

        const page = screen.getByTestId('route-page');
        expect(page.textContent).toBe(name);
        expect(page.parentElement.classList.contains(styles.container)).toBe(true);
    });

    it('puts the footer content inside the shared container', () => {
        render(<Footer network="testnet" />);

        const footer = screen.getByRole('contentinfo');
        expect(footer.firstElementChild.classList.contains(styles.container)).toBe(true);
    });
});
