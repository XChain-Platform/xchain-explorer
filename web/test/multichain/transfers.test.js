// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { configs } from '../../src/templates/lists/transfers.js';

const MULTI_CHAIN_PATHS = new Set([
    'airdrops',
    'dividends',
    'sweeps',
]);

describe('transfer list multi-chain configuration', () => {
    it('enables exactly the ruled transfer paths', () => {
        const configuredPaths = configs
            .filter(({ multiChain }) => multiChain === true)
            .map(({ path }) => path);

        expect(new Set(configuredPaths)).toEqual(MULTI_CHAIN_PATHS);
    });

    it('omits the flag from every other transfer path', () => {
        for (const listConfig of configs) {
            if (MULTI_CHAIN_PATHS.has(listConfig.path)) {
                expect(listConfig).toHaveProperty('multiChain', true);
            } else {
                expect(listConfig).not.toHaveProperty('multiChain');
            }
        }
    });
});
