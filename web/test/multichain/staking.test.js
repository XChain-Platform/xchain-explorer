// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { configs } from '../../src/templates/lists/staking.js';

const MULTI_CHAIN_PATHS = new Set([
    'stakes',
    'unstakes',
    'delegations',
    'contract_delegations',
    'delegation_revocations',
    'collects',
    'contract_stakes',
    'contract_unstakes',
]);

describe('staking multi-chain list configs', () => {
    it('enables exactly the ruled staking paths', () => {
        expect(configs.filter(({ multiChain }) => multiChain).map(({ path }) => path))
            .toEqual([...MULTI_CHAIN_PATHS]);
    });

    it('leaves the multi-chain flag absent from every other staking path', () => {
        for (const config of configs) {
            expect(Object.hasOwn(config, 'multiChain')).toBe(MULTI_CHAIN_PATHS.has(config.path));
        }
    });
});
