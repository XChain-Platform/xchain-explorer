/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { readFileSync } from 'node:fs';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { BalancesPanel } from '../../src/pages/address/AddressPage.jsx';
import styles from '../../src/pages/address/address.module.css';

afterEach(cleanup);

describe('address balance table fit', () => {
    it('uses fixed layout and hides price and value columns on phones', () => {
        render(
            <BalancesPanel
                balances={{
                    total: 1,
                    data: [{
                        amount: '12985.0467107',
                        decimals: 8,
                        coin_price: '0.0001',
                        supply: '1000000',
                        tick: 'A-VERY-LONG-TOKEN-NAME',
                    }],
                }}
                coin="TBTC"
            />,
        );

        const table = screen.getByRole('table');
        expect(table.classList.contains(styles.fixedLayout)).toBe(true);
        expect(screen.getAllByRole('columnheader').map((node) => node.textContent)).toEqual([
            'Token',
            'Amount',
            'Price (BTC)',
            'Value (BTC)',
            'Value (USD)',
            '% of portfolio',
            'View',
        ]);

        const css = readFileSync(
            'web/src/pages/address/address.module.css',
            'utf8',
        );
        expect(css).toMatch(
            /@media \(max-width: 720px\)[\s\S]*\.balanceTable th:nth-child\(3\),[\s\S]*\.balanceTable td:nth-child\(5\) \{\s*display: none;/,
        );
        const phone = css.slice(css.indexOf('@media (max-width: 720px)'));
        expect(phone).toMatch(/\.balanceAmount\s*\{[^}]*flex-wrap:\s*wrap;[^}]*white-space:\s*normal;/s);
        expect(phone).toMatch(/\.balanceTable td:nth-child\(2\) \{\s*width: 11rem;/);
    });
});
