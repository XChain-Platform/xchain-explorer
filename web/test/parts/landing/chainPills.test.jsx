// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ChainPills } from '../../../src/parts/landing/ChainPills.jsx';

afterEach(cleanup);

function links(view) {
    return within(view.getByRole('navigation', { name: 'Chain filter' })).getAllByRole('link');
}

describe('ChainPills', () => {
    it('orders testnet chains and formats chain counts and their sum', () => {
        const view = render(
            <ChainPills
                network="testnet"
                path="tokens"
                counts={{ TBTC: 3300, TLTC: 9, TDOGE: 59 }}
            />,
        );
        const pills = links(view);

        expect(pills.map(link => link.textContent)).toEqual([
            'All chains3,368',
            'Bitcoin3,300',
            'Litecoin9',
            'Dogecoin59',
        ]);
        expect(pills.map(link => link.getAttribute('href'))).toEqual([
            '/testnet/tokens',
            '/TBTC/tokens',
            '/TLTC/tokens',
            '/TDOGE/tokens',
        ]);
        expect(pills.map(link => link.getAttribute('aria-current'))).toEqual([
            'page', null, null, null,
        ]);
    });

    it('omits a missing count and sums the remaining numeric counts', () => {
        const view = render(
            <ChainPills
                network="testnet"
                path="token leaders"
                counts={{ TBTC: '33', TDOGE: 59, TLTC: null }}
            />,
        );
        const pills = links(view);

        expect(pills[0].textContent).toBe('All chains92');
        expect(within(pills[2]).queryByText('9')).toBeNull();
        expect(pills[2].querySelector('em')).toBeNull();
        expect(pills.map(link => link.getAttribute('href'))).toEqual([
            '/testnet/token%20leaders',
            '/TBTC/token%20leaders',
            '/TLTC/token%20leaders',
            '/TDOGE/token%20leaders',
        ]);
    });

    it('builds mainnet hrefs and marks the selected chain current', () => {
        const view = render(
            <ChainPills network="mainnet" coin="LTC" path="tokens" />,
        );
        const pills = links(view);

        expect(pills.map(link => link.getAttribute('href'))).toEqual([
            '/mainnet/tokens',
            '/BTC/tokens',
            '/LTC/tokens',
            '/DOGE/tokens',
        ]);
        expect(pills.map(link => link.getAttribute('aria-current'))).toEqual([
            null, null, 'page', null,
        ]);
        expect(pills.every(link => link.querySelector('em') === null)).toBe(true);
    });
});
