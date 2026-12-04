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
import { resolveNetworkList } from '../../src/shell/networkListRoute.js';

const CONFIGS = {
    tokens: { path: 'tokens', multiChain: true },
    sends: { path: 'sends' },
};
const listConfig = (path) => CONFIGS[path] ?? null;

function resolve(pathname) {
    return resolveNetworkList({ pathname }, { listConfig });
}

describe('resolveNetworkList', () => {
    it.each(['mainnet', 'testnet', 'regtest'])(
        'resolves a flagged list on %s',
        (network) => {
            expect(resolve(`/${network}/tokens`)).toEqual({
                kind: 'page',
                page: 'list',
                network,
                path: 'tokens',
                multiChain: true,
            });
        },
    );

    it('drops one trailing slash', () => {
        expect(resolve('/testnet/tokens/')).toEqual({
            kind: 'page',
            page: 'list',
            network: 'testnet',
            path: 'tokens',
            multiChain: true,
        });
    });

    it.each([
        '/testnet/sends',
        '/testnet/unknown',
        '/TBTC/tokens',
        '/testnet',
        '/testnet/search/X',
        '/testnet/tokens/extra',
        '/devnet/tokens',
    ])('returns null for unsupported route %s', (pathname) => {
        expect(resolve(pathname)).toBeNull();
    });

    it('remains unwired from the legacy resolver', () => {
        expect(resolveLocation(
            { pathname: '/testnet/tokens', search: '' },
            {
                coinNetwork: () => null,
                detailConfig: () => null,
                listConfig,
            },
        )).toEqual({ kind: 'notfound' });
    });
});
