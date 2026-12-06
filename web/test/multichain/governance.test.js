// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';

import { configs } from '../../src/templates/lists/governance.js';

const multiChainPaths = [
    'polls',
    'votes',
    'vote_delegations',
    'governance_proposals',
    'governance_votes',
];

describe('governance multi-chain lists', () => {
    it('enables exactly the governance lists available on multiple chains', () => {
        expect(configs.filter(({ multiChain }) => multiChain).map(({ path }) => path)).toEqual(
            multiChainPaths
        );
    });

    it('leaves all other governance lists without a multi-chain flag', () => {
        const expected = new Set(multiChainPaths);

        for (const config of configs) {
            if (!expected.has(config.path)) {
                expect(config).not.toHaveProperty('multiChain');
            }
        }
    });
});
