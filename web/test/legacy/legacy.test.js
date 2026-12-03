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
import { resolveLocation } from '../../src/shell/legacy.js';

const COIN_NETWORKS = {
    BTC: 'mainnet',
    DOGE: 'mainnet',
    LTC: 'mainnet',
    TBTC: 'testnet',
    TDOGE: 'testnet',
    TLTC: 'testnet',
    RBTC: 'regtest',
    RDOGE: 'regtest',
    RLTC: 'regtest',
};

const baseContext = {
    legacyBase: 'https://explorer.xchain.io/',
    origin: 'https://explorer-beta.xchain.io',
    rememberedNetwork: 'mainnet',
    defaultNetwork: 'testnet',
    coinNetwork: (code) => COIN_NETWORKS[code] ?? null,
};

function resolve(pathname, options = {}) {
    return resolveLocation(
        { pathname, search: options.search ?? '' },
        { ...baseContext, ...options.ctx },
    );
}

describe('resolveLocation', () => {
    it('resolves the live style guide', () => {
        expect(resolve('/styleguide')).toEqual({ kind: 'page', page: 'styleguide' });
        expect(resolve('/styleguide/')).toEqual({ kind: 'page', page: 'styleguide' });
    });

    it('resolves the top-level Terms page', () => {
        expect(resolve('/terms')).toEqual({
            kind: 'page',
            page: 'static',
            staticPath: 'terms',
        });
        expect(resolve('/terms/')).toEqual({
            kind: 'page',
            page: 'static',
            staticPath: 'terms',
        });
    });

    it('redirects root to a remembered supported network', () => {
        expect(resolve('/')).toEqual({ kind: 'redirect', to: '/mainnet' });
    });

    it('falls back to the default network for a devnet memory', () => {
        expect(resolve('/', { ctx: { rememberedNetwork: 'devnet' } })).toEqual({
            kind: 'redirect',
            to: '/testnet',
        });
    });

    it.each(['mainnet', 'testnet', 'regtest'])('resolves the %s home page', (network) => {
        expect(resolve(`/${network}`)).toEqual({ kind: 'page', page: 'home', network });
    });

    it('ignores one trailing slash', () => {
        expect(resolve('/regtest/')).toEqual({
            kind: 'page',
            page: 'home',
            network: 'regtest',
        });
    });

    it('decodes a search query', () => {
        expect(resolve('/testnet/search/VELVET%20DUCK')).toEqual({
            kind: 'page',
            page: 'search',
            network: 'testnet',
            query: 'VELVET DUCK',
        });
    });

    it('rejects a malformed search escape', () => {
        expect(resolve('/testnet/search/%E0%A4%A')).toEqual({ kind: 'notfound' });
    });

    it.each([
        ['token', 'A'],
        ['address', 'tb1qexample'],
        ['tx', 'abc123'],
    ])('resolves a coin %s page', (page, id) => {
        expect(resolve(`/TBTC/${page}/${id}`)).toEqual({
            kind: 'page',
            page,
            coin: 'TBTC',
            network: 'testnet',
            id,
        });
    });

    it('redirects a coin root to its network home', () => {
        expect(resolve('/RDOGE')).toEqual({ kind: 'redirect', to: '/regtest' });
    });

    it('resolves the coin Terms page', () => {
        expect(resolve('/TBTC/terms')).toEqual({
            kind: 'page',
            page: 'static',
            staticPath: 'terms',
            coin: 'TBTC',
            network: 'testnet',
        });
    });

    it('maps the old transaction route', () => {
        expect(resolve('/TBTC/transaction/abc')).toEqual({
            kind: 'redirect',
            to: '/TBTC/tx/abc',
        });
    });

    it('does not treat an unknown coin as a detail route', () => {
        expect(resolve('/XBTC/token/A')).toEqual({ kind: 'notfound' });
    });

    it('replaces another path under a known coin', () => {
        expect(resolve('/TBTC/assets', { search: '?x=1' })).toEqual({
            kind: 'legacy',
            href: 'https://explorer.xchain.io/TBTC/assets?x=1',
        });
    });

    it.each(['/about', '/api', '/privacy'])('replaces the legacy %s page', (pathname) => {
        expect(resolve(pathname)).toEqual({
            kind: 'legacy',
            href: `https://explorer.xchain.io${pathname}`,
        });
    });

    it.each(['/TBTC/assets', '/about'])(
        'does not replace %s when the legacy origin is current',
        (pathname) => {
            expect(resolve(pathname, {
                ctx: { origin: 'https://explorer.xchain.io' },
            })).toEqual({ kind: 'notfound' });
        },
    );

    it('returns not-found for anything else', () => {
        expect(resolve('/somewhere')).toEqual({ kind: 'notfound' });
    });
});
