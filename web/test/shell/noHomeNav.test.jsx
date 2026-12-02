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
import { afterEach, describe, expect, it } from 'vitest';
import { Header } from '../../src/shell/Header.jsx';

afterEach(cleanup);

describe('header home navigation', () => {
    it('uses the logo as the only link to the network home', () => {
        render(<Header network="mainnet" coin="TDOGE" />);

        expect(screen.queryByRole('link', { name: 'Home' })).toBeNull();
        expect(screen.getByRole('link', { name: 'XChain Explorer' }).getAttribute('href'))
            .toBe('/testnet');
    });
});
