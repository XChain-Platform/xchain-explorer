// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { listHref, listSubline } from '../../src/lists/listAddress.js';

const configs = [
    { path: 'tokens', multiChain: true },
    { path: 'sends' },
];
const listConfig = (path) => configs.find((config) => config.path === path);
const networks = [
    ['mainnet', 'BTC', ['BTC', 'DOGE', 'LTC'], 'Bitcoin (BTC) · Mainnet', 'All chains · Mainnet'],
    ['testnet', 'TBTC', ['TBTC', 'TDOGE', 'TLTC'], 'Bitcoin (TBTC) · Testnet', 'All chains · Testnet'],
    ['regtest', 'RBTC', ['RBTC', 'RDOGE', 'RLTC'], 'Bitcoin (RBTC) · Regtest', 'All chains · Regtest'],
];

describe('list addresses', () => {
    it.each(networks)('addresses %s lists by their multi-chain flag', (network, coin) => {
        expect(listHref({ coin, network, path: 'tokens' }, { listConfig }))
            .toBe(`/${network}/tokens`);
        expect(listHref({ coin, network, path: 'sends' }, { listConfig }))
            .toBe(`/${coin}/sends`);
        expect(listHref({ coin, path: 'tokens' }, { listConfig }))
            .toBe(`/${network}/tokens`);
    });

    it('keeps the coin address when a flagged list receives an unknown network', () => {
        expect(listHref({ coin: 'BTC', network: 'unknown', path: 'tokens' }, { listConfig }))
            .toBe('/BTC/tokens');
    });

    it.each(networks)('describes single-chain and all-chain %s lists', (
        network,
        coin,
        coins,
        singleChain,
        allChains,
    ) => {
        expect(listSubline({ network, coins: [coin] })).toBe(singleChain);
        expect(listSubline({ network, coins })).toBe(allChains);
    });
});
