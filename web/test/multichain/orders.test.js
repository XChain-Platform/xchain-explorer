// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { configs } from '../../src/templates/lists/orders.js';

const MULTI_CHAIN_PATHS = [
    'orders',
    'order_matches',
    'order_expires',
    'order_cancels',
    'order_edits',
];
const ORDER_CONFIGS = configs.filter(({ path }) => path !== 'markets');

describe('order multi-chain lists', () => {
    it('marks exactly the ruled paths as multi-chain', () => {
        expect(ORDER_CONFIGS
            .filter(({ multiChain }) => multiChain === true)
            .map(({ path }) => path))
            .toEqual(MULTI_CHAIN_PATHS);
    });

    it('leaves every other path without a multi-chain flag', () => {
        const multiChainPaths = new Set(MULTI_CHAIN_PATHS);

        for (const config of ORDER_CONFIGS) {
            if (!multiChainPaths.has(config.path)) {
                expect(config).not.toHaveProperty('multiChain');
            }
        }
    });
});
