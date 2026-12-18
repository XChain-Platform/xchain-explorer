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

import { reduceTxLifecycle } from '../../src/live/txLifecycle.js';

const HASH = 'AA11';

function frame(type, txHash = HASH) {
    return { type, data: { tx_hash: txHash } };
}

describe('reduceTxLifecycle', () => {
    const transitions = {
        MEMPOOL_ACTION: {
            missing: ['unconfirmed', false],
            unknown: ['unconfirmed', false],
            unconfirmed: ['unconfirmed', false],
            confirmed_indexing: ['confirmed_indexing', false],
            indexed: ['indexed', false],
        },
        MEMPOOL_REMOVED: {
            missing: ['missing', true],
            unknown: ['unknown', true],
            unconfirmed: ['unconfirmed', true],
            confirmed_indexing: ['confirmed_indexing', true],
            indexed: ['indexed', true],
        },
        TX_CONFIRMED: {
            missing: ['confirmed_indexing', true],
            unknown: ['confirmed_indexing', true],
            unconfirmed: ['confirmed_indexing', true],
            confirmed_indexing: ['confirmed_indexing', true],
            indexed: ['indexed', true],
        },
        TX_INDEXED: {
            missing: ['indexed', true],
            unknown: ['indexed', true],
            unconfirmed: ['indexed', true],
            confirmed_indexing: ['indexed', true],
            indexed: ['indexed', true],
        },
    };

    it.each([
        ...Object.entries(transitions).flatMap(([type, states]) => (
            Object.entries(states).map(([current, [state, reread]]) => (
                [current, type, state, reread]
            ))
        )),
    ])('%s plus %s returns %s and reread=%s', (current, type, state, reread) => {
        expect(reduceTxLifecycle(current, frame(type), HASH)).toEqual({ state, reread });
    });

    it.each(['missing', 'unknown', 'unconfirmed', 'confirmed_indexing', 'indexed'])(
        'keeps %s on NEW_BLOCK without rereading',
        (state) => {
            expect(reduceTxLifecycle(state, {
                type: 'NEW_BLOCK',
                data: { block_index: '12' },
            }, HASH)).toEqual({ state, reread: false });
        },
    );

    it('ignores an unrelated transaction', () => {
        expect(reduceTxLifecycle('unconfirmed', frame('TX_CONFIRMED', 'BB22'), HASH))
            .toEqual({ state: 'unconfirmed', reread: false });
    });

    it('accepts the REST view object as current state', () => {
        expect(reduceTxLifecycle({ state: 'unconfirmed' }, frame('MEMPOOL_REMOVED'), HASH))
            .toEqual({ state: 'unconfirmed', reread: true });
    });
});
