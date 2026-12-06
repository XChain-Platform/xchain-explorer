// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { configs } from '../../src/templates/lists/history.js';

describe('History multi-chain config', () => {
    it('enables multi-chain loading on exactly the History path', () => {
        const multiChainPaths = configs
            .filter(({ multiChain }) => multiChain === true)
            .map(({ path }) => path);

        expect(multiChainPaths).toEqual(['history']);
    });

    it('leaves the flag absent from every other History config', () => {
        const singleChainConfigs = configs.filter(({ path }) => path !== 'history');

        expect(singleChainConfigs.every((config) => !Object.hasOwn(config, 'multiChain')))
            .toBe(true);
    });
});
