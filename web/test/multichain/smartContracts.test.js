// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { configs } from '../../src/templates/lists/smartContracts.js';

const MULTI_CHAIN_PATHS = [
    'contracts',
    'deploy_chunks',
    'executions',
    'deposits',
    'withdrawals',
];

describe('smart contract multi-chain lists', () => {
    it('enables exactly the ruled list paths', () => {
        expect(configs.filter(({ multiChain }) => multiChain).map(({ path }) => path)).toEqual(
            MULTI_CHAIN_PATHS,
        );
    });

    it('leaves every other list without a multi-chain flag', () => {
        for (const config of configs) {
            if (!MULTI_CHAIN_PATHS.includes(config.path)) {
                expect(config).not.toHaveProperty('multiChain');
            }
        }
    });
});
