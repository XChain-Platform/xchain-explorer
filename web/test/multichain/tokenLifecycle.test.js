// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { configs } from '../../src/templates/lists/tokenLifecycle.js';

const MULTI_CHAIN_PATHS = ['tokens', 'collectibles', 'issues', 'mints', 'destroys', 'callbacks'];

describe('token lifecycle list multi-chain configuration', () => {
    it('enables exactly the token lifecycle lists with chain-specific data', () => {
        expect(configs
            .filter((config) => config.multiChain === true)
            .map((config) => config.path))
            .toEqual(MULTI_CHAIN_PATHS);
    });

    it('does not flag the remaining token lifecycle lists', () => {
        const remaining = configs.filter((config) => !MULTI_CHAIN_PATHS.includes(config.path));

        for (const config of remaining) {
            expect(config).not.toHaveProperty('multiChain');
        }
    });
});
