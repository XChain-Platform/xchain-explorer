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
import { proofRefusal } from '../../../src/pages/action/proofRefusal.js';

function refusal(status, body) {
    return Object.assign(new Error(`Request failed with status ${status}`), { status, body });
}

describe('proofRefusal', () => {
    it('reads an uncheckpointed block as a final, informational verdict', () => {
        const shown = proofRefusal(refusal(409, {
            error: 'The action\'s block is not checkpointed (no signed block_merkle_root to bind to)',
            code: 'ACTION_BLOCK_NOT_CHECKPOINTED',
        }));
        expect(shown).toEqual({
            variant: 'info',
            title: 'Not provable',
            text: 'This action\'s block has no signed checkpoint, and action proofs are available only for checkpointed blocks. '
                + 'If the action is very recent, its block may still get one, so reload in a few minutes to check again.',
            retry: false,
        });
    });

    it('reads a pre-commitment checkpoint as not provable', () => {
        const shown = proofRefusal(refusal(409, { code: 'CHECKPOINT_PRE_COMMITMENT', error: 'x' }));
        expect(shown.variant).toBe('info');
        expect(shown.title).toBe('Not provable');
        expect(shown.text).toMatch(/predates committed state roots/);
        expect(shown.retry).toBe(false);
    });

    it('falls back to the server message for another 409 code', () => {
        const shown = proofRefusal(refusal(409, { code: 'SOMETHING_NEW', error: 'Server says no' }));
        expect(shown).toEqual({ variant: 'info', title: 'Not provable', text: 'Server says no', retry: false });
    });

    it('reads 404 as no proof available', () => {
        const shown = proofRefusal(refusal(404, { code: 'ACTION_NOT_FOUND', error: 'No such action on this server' }));
        expect(shown).toEqual({
            variant: 'info',
            title: 'No proof available',
            text: 'No such action on this server',
            retry: false,
        });
    });

    it('offers a retry for the rate limit and a stale mirror', () => {
        const limited = proofRefusal(refusal(429, null));
        expect(limited.variant).toBe('warning');
        expect(limited.retry).toBe(true);
        expect(limited.text).not.toMatch(/status/);

        const stale = proofRefusal(refusal(503, {
            error: 'Hub-mirror has not completed its initial bootstrap; consensus data is unavailable rather than served empty.',
            code: 'MIRROR_NOT_BOOTSTRAPPED',
        }));
        expect(stale.variant).toBe('warning');
        expect(stale.retry).toBe(true);
        expect(stale.text).toBe('Hub-mirror has not completed its initial bootstrap; '
            + 'consensus data is unavailable rather than served empty. Try again shortly.');
    });

    it('shows the server message for an unexpected failure', () => {
        expect(proofRefusal(refusal(500, { error: 'Server error' }))).toEqual({
            variant: 'error',
            title: 'Could not load proof',
            text: 'Server error',
            retry: true,
        });
        expect(proofRefusal(new TypeError('Failed to fetch')).text).toBe('Failed to fetch');
        expect(proofRefusal(null).text).toBe('The proof request failed.');
    });
});
