// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';

import {
    checkpointListResponse,
    nearbyCheckpointQuery,
} from '../../src/pages/checkpoint/nearbyCheckpoints.js';

describe('nearbyCheckpointQuery', () => {
    it.each([164616, '164616'])('builds the default window around block %s', (block_index) => {
        expect(nearbyCheckpointQuery({ block_index })).toEqual({
            from: 164591,
            to: 164641,
        });
    });

    it('clamps the lower end of the window to zero', () => {
        expect(nearbyCheckpointQuery({ block_index: 10 })).toEqual({
            from: 0,
            to: 35,
        });
    });

    it('uses a custom span', () => {
        expect(nearbyCheckpointQuery({ block_index: 164616 }, 5)).toEqual({
            from: 164611,
            to: 164621,
        });
    });

    it('returns null when the block is missing', () => {
        expect(nearbyCheckpointQuery({})).toBeNull();
    });

    it.each([null, NaN, Infinity, true, {}, ' ', 'not-a-block'])(
        'returns null for invalid block %s',
        (block_index) => {
            expect(nearbyCheckpointQuery({ block_index })).toBeNull();
        },
    );
});

describe('checkpointListResponse', () => {
    const rows = [{ block_index: 1 }, { block_index: 2 }];

    it('maps checkpoint rows and count', () => {
        expect(checkpointListResponse({ checkpoints: rows, count: 2 })).toEqual({
            rows,
            total: 2,
        });
    });

    it('derives the total when count is missing', () => {
        expect(checkpointListResponse({ checkpoints: rows })).toEqual({
            rows,
            total: 2,
        });
    });

    it.each([null, {}])('maps %j to an empty result', (body) => {
        expect(checkpointListResponse(body)).toEqual({ rows: [], total: 0 });
    });

    it('falls back for invalid rows and counts', () => {
        expect(checkpointListResponse({ checkpoints: {}, count: -1 })).toEqual({
            rows: [],
            total: 0,
        });
    });
});
