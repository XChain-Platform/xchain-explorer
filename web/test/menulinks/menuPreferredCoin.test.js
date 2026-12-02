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

const LEGACY_BASE = 'https://old.example';

function legacyHrefs(links) {
    return [
        ...links.nav.slice(1).map(({ href }) => href),
        links.history.href,
        ...links.groups.flatMap(({ items }) => items.map(({ href }) => href)),
    ];
}

describe('preferred menu coin', () => {
    it('uses a preferred coin from the current network for legacy links', () => {
        const links = menuLinks({
            legacyBase: LEGACY_BASE,
            network: 'testnet',
            preferredCoin: 'TDOGE',
        });

        expect(links.nav[0].href).toBe('/testnet');
        expect(links.nav.find(({ label }) => label === 'Tokens').href).toBe(
            'https://old.example/TDOGE/tokens',
        );
        expect(links.history.href).toBe('https://old.example/TDOGE/history');
        legacyHrefs(links).forEach((href) => {
            expect(href).toMatch(/^https:\/\/old\.example\/TDOGE\//);
        });
    });

    it.each(['DOGE', 'XYZ'])(
        'falls back to the network BTC coin for preferred coin %s',
        (preferredCoin) => {
            const links = menuLinks({
                legacyBase: LEGACY_BASE,
                network: 'testnet',
                preferredCoin,
            });

            legacyHrefs(links).forEach((href) => {
                expect(href).toMatch(/^https:\/\/old\.example\/TBTC\//);
            });
        },
    );

    it('gives a valid page coin precedence over the preferred coin', () => {
        const links = menuLinks({
            legacyBase: LEGACY_BASE,
            coin: 'TLTC',
            network: 'testnet',
            preferredCoin: 'TDOGE',
        });

        legacyHrefs(links).forEach((href) => {
            expect(href).toMatch(/^https:\/\/old\.example\/TLTC\//);
        });
    });

    it('selects a preferred coin directly', () => {
        expect(menuCoin({ network: 'mainnet', preferredCoin: 'LTC' })).toBe('LTC');
    });
});
