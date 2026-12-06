// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { configs } from '../../src/templates/lists/dataAndCrossChain.js';

const MULTI_CHAIN_PATHS = [
    'broadcasts',
    'messages',
    'files',
    'xcalls',
    'cross_chain_settlements',
];

describe('data and cross-chain multichain configs', () => {
    it('enables only lists with chain-specific timestamped data', () => {
        expect(configs.filter(({ multiChain }) => multiChain).map(({ path }) => path)).toEqual(
            MULTI_CHAIN_PATHS,
        );

        for (const config of configs.filter(({ path }) => !MULTI_CHAIN_PATHS.includes(path))) {
            expect(config).not.toHaveProperty('multiChain');
        }
    });
});
