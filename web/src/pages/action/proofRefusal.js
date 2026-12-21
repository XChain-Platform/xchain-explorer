// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const NOT_PROVABLE = Object.freeze({
    ACTION_BLOCK_NOT_CHECKPOINTED:
        'This action\'s block has no signed checkpoint, and action proofs are available only for checkpointed blocks. '
        + 'If the action is very recent, its block may still get one, so reload in a few minutes to check again.',
    CHECKPOINT_PRE_COMMITMENT:
        'The checkpoint for this action\'s block predates committed state roots, so it cannot bind a proof.',
});

// Turn a proof route refusal into a notice: 409 and 404 are final verdicts, 429 and 503 are worth a retry.
export function proofRefusal(error) {
    const status = error?.status;
    const code = error?.body?.code ? String(error.body.code) : '';
    const serverText = error?.body?.error ? String(error.body.error) : '';
    if (status === 409) {
        return {
            variant: 'info',
            title: 'Not provable',
            text: NOT_PROVABLE[code] || serverText || 'This action cannot be proven against a signed checkpoint.',
            retry: false,
        };
    }
    if (status === 404) {
        return {
            variant: 'info',
            title: 'No proof available',
            text: serverText || 'No proof is available for this action.',
            retry: false,
        };
    }
    if (status === 429) {
        return {
            variant: 'warning',
            title: 'Too many proof requests',
            text: 'Wait a moment and try again.',
            retry: true,
        };
    }
    if (status === 503) {
        return {
            variant: 'warning',
            title: 'Proof data is catching up',
            text: serverText ? `${serverText.replace(/\.+$/, '')}. Try again shortly.` : 'Try again shortly.',
            retry: true,
        };
    }
    return {
        variant: 'error',
        title: 'Could not load proof',
        text: serverText || error?.message || 'The proof request failed.',
        retry: true,
    };
}
