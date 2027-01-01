// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';

import { menuCoin, menuLinks } from '../../src/shell/menuLinks.js';
import { listConfig } from '../../src/templates/listRegistry.js';

const LEGACY_BASE = 'https://old.example';

function internalHrefs(links) {
    return [
        ...links.phoneNav.map(({ href }) => href),
        links.history.href,
        ...links.groups.flatMap(({ items }) => items.map(({ href }) => href)),
    ];
}

function expectInternalHrefs(links, coin, network, allChains = true) {
    internalHrefs(links).forEach((href) => {
        const path = href.split('/').at(-1);
        if (allChains && path === 'mempool') {
            expect(href).toBe(`/${network}/mempool`);
            return;
        }
        const root = listConfig(path)?.multiChain === true ? network : coin;
        expect(href).toBe(`/${root}/${path}`);
    });
}

describe('preferred menu coin', () => {
    it('uses a preferred coin from the current network for new-site links', () => {
        const links = menuLinks({
            legacyBase: LEGACY_BASE,
            network: 'testnet',
            preferredCoin: 'TDOGE',
        });

        expect(links.home).toBe('/testnet');
        expect(links.phoneNav.find(({ label }) => label === 'Tokens').href).toBe(
            '/testnet/tokens',
        );
        expect(links.history.href).toBe('/testnet/history');
        expectInternalHrefs(links, 'TDOGE', 'testnet');
    });

    it.each(['DOGE', 'XYZ'])(
        'falls back to the network BTC coin for preferred coin %s',
        (preferredCoin) => {
            const links = menuLinks({
                legacyBase: LEGACY_BASE,
                network: 'testnet',
                preferredCoin,
            });

            expectInternalHrefs(links, 'TBTC', 'testnet');
        },
    );

    it('gives a valid page coin precedence over the preferred coin', () => {
        const links = menuLinks({
            legacyBase: LEGACY_BASE,
            coin: 'TLTC',
            network: 'testnet',
            preferredCoin: 'TDOGE',
        });

        expectInternalHrefs(links, 'TLTC', 'testnet', false);
    });

    it('selects a preferred coin directly', () => {
        expect(menuCoin({ network: 'mainnet', preferredCoin: 'LTC' })).toBe('LTC');
    });
});
