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
    listConfig: (path) => (['sends', 'cross_chain_matches'].includes(path) ? { path } : null),
    detailConfig: (type) => (['block', 'market'].includes(type) ? { type } : null),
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

    it.each(['about', 'api', 'privacy', 'terms'])(
        'resolves the top-level %s page',
        (staticPath) => {
            expect(resolve(`/${staticPath}`)).toEqual({
                kind: 'page',
                page: 'static',
                staticPath,
            });
            expect(resolve(`/${staticPath}/`)).toEqual({
                kind: 'page',
                page: 'static',
                staticPath,
            });
        },
    );

    it('redirects root to a remembered supported network', () => {
        expect(resolve('/')).toEqual({ kind: 'redirect', to: '/mainnet' });
    });

    it('falls back to the default network for a devnet memory', () => {
        expect(resolve('/', { ctx: { rememberedNetwork: 'devnet' } })).toEqual({
            kind: 'redirect',
            to: '/testnet',
        });
    });

    it('redirects legacy search entry points to the remembered network', () => {
        expect(resolve('/search')).toEqual({ kind: 'redirect', to: '/mainnet' });
        expect(resolve('/search', { search: '?q=XCHAIN' })).toEqual({
            kind: 'redirect',
            to: '/mainnet/search/XCHAIN',
        });
    });

    it('redirects coin search entry points to the coin network', () => {
        expect(resolve('/TBTC/search')).toEqual({ kind: 'redirect', to: '/testnet' });
        expect(resolve('/TBTC/search', { search: '?q=XCHAIN' })).toEqual({
            kind: 'redirect',
            to: '/testnet/search/XCHAIN',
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

    it('resolves a coin anchor row-root page', () => {
        const rowRoot = 'ab'.repeat(32);
        expect(resolve(`/TDOGE/anchor_rows/testnet/${rowRoot}`)).toEqual({
            kind: 'page',
            page: 'anchorRows',
            coin: 'TDOGE',
            network: 'testnet',
            anchorNetwork: 'testnet',
            rowRoot,
        });
    });

    it.each([
        '/TDOGE/anchor_rows/devnet/ab',
        '/TDOGE/anchor_rows/testnet/not-a-root',
        '/TDOGE/anchor_rows/testnet/ab/extra',
    ])('rejects malformed anchor row-root path %s', (pathname) => {
        expect(resolve(pathname)).toEqual({ kind: 'notfound' });
    });

    it.each(['sends', 'cross_chain_matches'])('resolves the registered %s list', (path) => {
        expect(resolve(`/TBTC/${path}`)).toEqual({
            kind: 'page',
            page: 'list',
            coin: 'TBTC',
            network: 'testnet',
            path,
        });
    });

    it('resolves the production History list without an injected registry', () => {
        expect(resolve('/TBTC/history', { ctx: { listConfig: undefined } })).toEqual({
            kind: 'page',
            page: 'list',
            coin: 'TBTC',
            network: 'testnet',
            path: 'history',
        });
    });

    it('resolves an unregistered list to not-found', () => {
        expect(resolve('/TBTC/not_registered')).toEqual({ kind: 'notfound' });
    });

    it('resolves a registered detail page', () => {
        expect(resolve('/TBTC/block/163736')).toEqual({
            kind: 'page',
            page: 'detail',
            coin: 'TBTC',
            network: 'testnet',
            type: 'block',
            query: '163736',
        });
    });

    it('joins both market route segments for the detail query', () => {
        expect(resolve('/TBTC/market/XCHAIN/BTC')).toEqual({
            kind: 'page',
            page: 'detail',
            coin: 'TBTC',
            network: 'testnet',
            type: 'market',
            query: 'XCHAIN/BTC',
        });
    });

    it('loads the production block config without an injected registry', () => {
        expect(resolve('/TBTC/block/163736', { ctx: { detailConfig: undefined } })).toEqual({
            kind: 'page',
            page: 'detail',
            coin: 'TBTC',
            network: 'testnet',
            type: 'block',
            query: '163736',
        });
    });

    it('resolves an unregistered detail page to not-found', () => {
        expect(resolve('/TBTC/oracle/XCHAIN')).toEqual({ kind: 'notfound' });
    });

    it('does not treat an unknown coin as a detail route', () => {
        expect(resolve('/XBTC/token/A')).toEqual({ kind: 'notfound' });
    });

    it('resolves another path under a known coin to not-found', () => {
        expect(resolve('/TBTC/assets', { search: '?x=1' })).toEqual({ kind: 'notfound' });
    });

    it('resolves an unknown path under a known coin to not-found', () => {
        expect(resolve('/TBTC/nope-404')).toEqual({ kind: 'notfound' });
        expect(resolve('/TDOGE/a/b/c/d')).toEqual({ kind: 'notfound' });
    });

    it('does not replace a coin page when the legacy origin is current', () => {
        expect(resolve('/TBTC/assets', {
            ctx: { origin: 'https://explorer.xchain.io' },
        })).toEqual({ kind: 'notfound' });
    });

    it('returns not-found for anything else', () => {
        expect(resolve('/somewhere')).toEqual({ kind: 'notfound' });
    });
});
