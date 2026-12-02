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

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { BalancesPanel } from '../../src/pages/address/AddressPage.jsx';
import styles from '../../src/pages/address/address.module.css';

afterEach(cleanup);

describe('address balance table fit', () => {
    it('uses fixed layout and places the mobile share below the amount', () => {
        render(
            <BalancesPanel
                balances={{
                    total: 1,
                    data: [{
                        amount: '12985.0467107',
                        decimals: 8,
                        supply: '1000000',
                        tick: 'A-VERY-LONG-TOKEN-NAME',
                    }],
                }}
                coin="TBTC"
            />,
        );

        const table = screen.getByRole('table');
        expect(table.classList.contains(styles.fixedLayout)).toBe(true);

        const amount = screen.getByText('12,985.0467107');
        const phoneLine = amount.querySelector(`.${styles.phoneLine}`);
        expect(phoneLine).not.toBeNull();
        expect(phoneLine.textContent).toBe('Share: 1.30%');
        expect(phoneLine.closest('td')).toBe(amount.closest('td'));
    });
});
