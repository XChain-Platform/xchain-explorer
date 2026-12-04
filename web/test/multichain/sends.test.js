// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { configs } from '../../src/templates/lists/sends.js';

const MULTI_CHAIN_PATHS = ['sends'];
const multiChainPathSet = new Set(MULTI_CHAIN_PATHS);

describe('sends list multi-chain configuration', () => {
    it('enables the exact ruled set of paths', () => {
        expect(configs
            .filter(({ multiChain }) => multiChain === true)
            .map(({ path }) => path)).toEqual(MULTI_CHAIN_PATHS);
    });

    it('leaves every other config without the flag', () => {
        configs
            .filter(({ path }) => !multiChainPathSet.has(path))
            .forEach((config) => {
                expect(config).not.toHaveProperty('multiChain');
            });
    });
});
