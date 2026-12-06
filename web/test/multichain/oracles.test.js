// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { configs } from '../../src/templates/lists/oracles.js';

describe('oracle list multi-chain configuration', () => {
    it('enables exactly the supported oracle lists', () => {
        const multiChainPaths = configs
            .filter(({ multiChain }) => multiChain === true)
            .map(({ path }) => path);

        expect(multiChainPaths).toEqual(['prices', 'attestations']);
    });

    it('leaves every other oracle list single-chain', () => {
        const singleChainPaths = ['oracle_prices', 'price_snapshots', 'anchors'];

        for (const path of singleChainPaths) {
            const config = configs.find((candidate) => candidate.path === path);

            expect(config).toBeDefined();
            expect(config).not.toHaveProperty('multiChain');
        }
    });
});
