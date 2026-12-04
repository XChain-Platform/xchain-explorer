// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { configs } from '../../src/templates/lists/swapsAndCoinpay.js';

const MULTI_CHAIN_PATHS = [
    'swaps',
    'swap_matches',
    'swap_expires',
    'swap_cancels',
    'swap_edits',
    'coinpays',
    'coinpay_expires',
];

describe('swap and coinpay multi-chain lists', () => {
    it('marks exactly the ruled paths as multi-chain', () => {
        expect(
            configs.filter(({ multiChain }) => multiChain === true).map(({ path }) => path),
        ).toEqual(MULTI_CHAIN_PATHS);
    });

    it('leaves every other path without a multi-chain flag', () => {
        const multiChainPaths = new Set(MULTI_CHAIN_PATHS);

        configs.forEach((config) => {
            if (multiChainPaths.has(config.path)) {
                expect(config.multiChain).toBe(true);
            } else {
                expect(config).not.toHaveProperty('multiChain');
            }
        });
    });
});
