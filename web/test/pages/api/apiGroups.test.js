// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';
import openapi from '../../../../docs/openapi.json';
import { apiGroups, endpointTotal } from '../../../src/pages/api/apiGroups.js';

const fixture = {
    paths: {
        first: {
            get: { tags: ['Tokens'] },
            post: { tags: ['Core'] },
            parameters: [{ name: 'ignored' }],
        },
        second: {
            delete: { tags: ['Tokens', 'Extra'] },
        },
        third: {
            patch: { tags: ['Extra'] },
        },
    },
};

describe('apiGroups', () => {
    it('counts operations by tag and keeps unknown tags after the known order', () => {
        const groups = apiGroups(fixture);

        expect(endpointTotal(fixture)).toBe(4);
        expect(groups.map(({ name, count, description }) => ({ name, count, description })))
            .toEqual([
                {
                    name: 'Core',
                    count: 1,
                    description: 'Blocks, actions, addresses, balances and search',
                },
                {
                    name: 'Tokens',
                    count: 2,
                    description: 'Token detail, holders, issues, mints and collectibles',
                },
                { name: 'Extra', count: 2, description: '' },
            ]);
        expect(groups.every(({ icon }) => typeof icon === 'object')).toBe(true);
    });

    it('matches the documented API operation and group totals', () => {
        const groups = apiGroups(openapi);

        expect(endpointTotal(openapi)).toBe(266);
        expect(groups).toHaveLength(17);
        expect(Object.fromEntries(groups.map(({ name, count }) => [name, count]))).toMatchObject({
            Core: 27,
            Tokens: 17,
            'Action history': 29,
            Markets: 35,
            Governance: 17,
            Proofs: 5,
        });
    });
});
