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

const context = {
    rememberedNetwork: 'mainnet',
    defaultNetwork: 'testnet',
    coinNetwork: (code) => ({ TDOGE: 'testnet' })[code] ?? null,
    listConfig: () => null,
    detailConfig: () => null,
};

function resolve(pathname) {
    return resolveLocation({ pathname, search: '' }, context);
}

describe('legacy shop route', () => {
    const address = 'nWuW1nUtDapajC99Vq99UHAAgXV35x3AS8';
    const expected = {
        kind: 'page',
        page: 'shop',
        coin: 'TDOGE',
        network: 'testnet',
        id: address,
    };

    it('resolves a shop address with or without a trailing slash', () => {
        expect(resolve(`/TDOGE/shop/${address}`)).toEqual(expected);
        expect(resolve(`/TDOGE/shop/${address}/`)).toEqual(expected);
    });

    it.each(['/TDOGE/shop', '/TDOGE/shop/a/b', '/NOPE/shop/x'])(
        'keeps invalid shop path %s at not-found',
        (pathname) => {
            expect(resolve(pathname)).toEqual({ kind: 'notfound' });
        },
    );
});
