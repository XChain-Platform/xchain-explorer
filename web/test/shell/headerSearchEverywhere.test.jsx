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
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Header } from '../../src/shell/Header.jsx';

afterEach(cleanup);

describe('header search', () => {
    it('uses the same visible search form on every page', () => {
        const home = render(<Header network="testnet" page="home" />);
        const homeSearch = screen.getByRole('search');

        expect(within(homeSearch).getByRole('button', { name: 'Search' })).toBeTruthy();
        const homeClassName = homeSearch.className;
        home.unmount();

        render(<Header network="testnet" page="token" />);
        expect(screen.getByRole('search').className).toBe(homeClassName);
    });

    it('has no page-specific search hiding hooks', () => {
        const header = readFileSync(
            `${process.cwd()}/web/src/shell/Header.jsx`,
            'utf8',
        );
        const shellCss = readFileSync(
            `${process.cwd()}/web/src/shell/shell.module.css`,
            'utf8',
        );

        expect(header).not.toMatch(/homeSearch|hideSearch/);
        expect(shellCss).not.toContain('.homeSearch');
    });
});
