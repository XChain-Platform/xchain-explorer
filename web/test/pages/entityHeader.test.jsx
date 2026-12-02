// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import addressFixture from '../fixtures/testnet/TBTC_api_address_tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl-37acc1610a83.json';
import addressNetworkFixture from '../fixtures/testnet/TBTC_api_network-8f71a6037d55.json';
import tokenFixture from '../fixtures/testnet/TDOGE_api_token_VELVETDUCK-65cf8737504e.json';
import tokenNetworkFixture from '../fixtures/testnet/TDOGE_api_network-7c19858413bf.json';
import { AddressHeader } from '../../src/pages/address/AddressHeader.jsx';
import { TokenHeader } from '../../src/pages/token/TokenHeader.jsx';
import entityStyles from '../../src/parts/entityHeader.module.css';

const ADDRESS = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';

afterEach(cleanup);

function parts(view, heading) {
    const identity = view.getByRole('heading', { name: heading }).closest('header');
    const main = identity.parentElement;
    const shell = main.parentElement;
    const card = shell.parentElement;
    return {
        card,
        shell,
        art: shell.firstElementChild,
        main,
        identity,
        sheet: identity.nextElementSibling,
    };
}

describe('shared entity header layout', () => {
    it('uses the same structural classes and exactly two sheet columns', () => {
        const addressView = render(
            <AddressHeader
                coin="TBTC"
                address={ADDRESS}
                info={addressFixture.body}
                network={addressNetworkFixture.body}
            />,
        );
        const addressParts = parts(addressView, ADDRESS);
        cleanup();

        const tokenView = render(
            <TokenHeader
                token={tokenFixture.body}
                network={tokenNetworkFixture.body}
                tis={{ name: 'Velvet Duck' }}
            />,
        );
        const tokenParts = parts(tokenView, 'Velvet Duck');

        for (const name of ['card', 'shell', 'art', 'main', 'identity', 'sheet']) {
            expect(addressParts[name].classList.contains(entityStyles[name])).toBe(true);
            expect(tokenParts[name].classList.contains(entityStyles[name])).toBe(true);
            expect(tokenParts[name].className).toBe(addressParts[name].className);
        }
        for (const header of [addressParts, tokenParts]) {
            expect([...header.sheet.children].map((column) => column.tagName)).toEqual(['DL', 'DL']);
        }
    });
});
